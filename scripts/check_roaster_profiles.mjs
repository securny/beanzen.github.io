import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buildProfile, htmlBlock } from "../assets/js/profile-builder.mjs";
import { inspectProfile } from "../assets/js/profile-check.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("accepts existing coffee and catalog QR profiles", () => {
  const demo = JSON.parse(read("_data/roaster_inline_example.json"));
  assert.equal(demo.schemaVersion, "0.5");
  const recipes = [...demo.recipes, JSON.parse(read("_data/drip_bag.json"))];
  const catalog = inspectProfile(JSON.stringify({ schemaVersion: demo.schemaVersion, recipes }));
  assert.deepEqual(catalog.recipes.map(recipe => recipe.name), ["Demo V60", "Demo French press", "Demo Drip Bag"]);
  assert.equal(catalog.coffee, undefined);
  for (const schemaVersion of ["0.5", "0.6", "0.7", "0.8"]) {
    const profile = inspectProfile(JSON.stringify({ ...demo, schemaVersion }));
    assert.equal(profile.coffee.name, "Beanzen Demo Coffee");
    assert.equal(profile.recipes.length, 2);
  }
  assert.ok(inspectProfile(read("assets/roasters/developer/recipe-with-preparation.json")).recipes.length);
});

test("supports 0.7 profiles without inferring a timeline", () => {
  const filter = read("assets/developers/examples/filter.json");
  const steps = inspectProfile(filter).recipes[0].steps;
  assert.equal(steps[1].duration, 30);
  assert.equal(steps[2].time, undefined);
  assert.equal(steps[2].target.brewRatio, 16);
  assert.ok(inspectProfile(read("assets/developers/examples/beanzen.json")).recipes.length);
  assert.throws(() => inspectProfile(filter.replace('"0.7"', '"0.9"')), /version/);
  const doc = JSON.parse(filter);
  delete doc.recipes[0].steps[1].duration;
  assert.ok(inspectProfile(JSON.stringify(doc)).errors);
});

test("checks preparation separately from sequential brewing actions", () => {
  const doc = JSON.parse(read("assets/developers/examples/filter.json"));
  doc.recipes[0].steps.unshift({ action: "attachFilter", duration: 10 });
  assert.throws(() => inspectProfile(JSON.stringify(doc)), /preparation/);
  delete doc.recipes[0].steps[0].duration;
  assert.ok(inspectProfile(JSON.stringify(doc)).recipes.length);
});

function builderRecipe() {
  const demo = JSON.parse(read("_data/roaster_inline_example.json"));
  const recipe = {
    values: { id: demo.recipes[0].id, recipeName: "V60", dose: 15, finalWeight: 240, brewTime: 180 },
    preparation: [
      { values: { action: "attachFilter", comment: "Rinse <filter>" } },
      { values: { action: "addGrounds", comment: "" } }
    ],
    steps: [{ values: { time: 0, duration: 30, action: "pour", targetWeight: 240 } }]
  };
  return { recipe, build: () => buildProfile({ values: demo.coffee[0] }, [], [recipe]) };
}

test("water components preserve units, decimal commas and zero in both modes", () => {
  const { recipe, build } = builderRecipe();
  assert.equal(build().recipes[0].water, undefined);
  recipe.composition = [
    { values: { compound: " NaCl ", amount: "2,5", unit: "mgPerL" } },
    { values: { compound: "Mg", amount: "0", unit: "ppmCaCO3" } }
  ];
  const expected = [
    { compound: "NaCl", amount: 2.5, unit: "mgPerL" },
    { compound: "Mg", amount: 0, unit: "ppmCaCO3" }
  ];
  for (const profile of [build(), buildProfile(null, [], [recipe])]) {
    assert.deepEqual(inspectProfile(JSON.stringify(profile)).recipes[0].water.composition, expected);
  }
  recipe.values.waterName = "Test";
  recipe.composition = [];
  assert.deepEqual(build().recipes[0].water, { name: "Test" });
});

test("water components require a substance, concentration and explicit unit", () => {
  const { recipe, build } = builderRecipe();
  const valid = { compound: "MgSO4", amount: "2.5", unit: "mgPerL" };
  for (const invalid of [{ compound: " " }, { compound: "x".repeat(21) }, { amount: "" },
    { amount: "-1" }, { amount: "Infinity" }, { amount: "1,2.3" }, { unit: "" }, { unit: "ppm" }]) {
    recipe.composition = [{ values: { ...valid, ...invalid }, fields: {} }];
    assert.throws(build, /compoundAmount|compoundLength|requiredField/);
  }
  recipe.composition = Array(20).fill({ values: valid, fields: {} });
  assert.equal(build().recipes[0].water.composition.length, 20);
  recipe.composition.push(recipe.composition[0]);
  assert.throws(build, /compoundLimit/);
});

test("builder exports 0.6 preparation in order without changing timed steps", () => {
  const { recipe, build } = builderRecipe();
  const profile = build();
  assert.equal(profile.schemaVersion, "0.6");
  const html = htmlBlock(profile);
  assert.ok(!html.includes("<filter>"));
  const json = html.slice(html.indexOf("{"), html.lastIndexOf("}") + 1);
  const steps = inspectProfile(json).recipes[0].steps;
  assert.deepEqual(steps, [
    { action: "attachFilter", comment: "Rinse <filter>" },
    { action: "addGrounds" },
    { time: 0, duration: 30, action: "pour", target: { weight: 240 } }
  ]);
  recipe.preparation.reverse();
  assert.equal(build().recipes[0].steps[0].action, "addGrounds");
  recipe.preparation = [];
  assert.deepEqual(build().recipes[0].steps, steps.slice(2));
});

test("builder requires a preparation action and a timed start", () => {
  const { recipe, build } = builderRecipe();
  const step = recipe.preparation[0];
  step.fields = {};
  step.values.action = " ";
  assert.throws(build, /requiredField/);
  step.values.action = "pause";
  assert.throws(build, /preparationPause/);
  step.values.action = "attachFilter";
  recipe.steps[0].fields = {};
  recipe.steps[0].values.time = 5;
  assert.throws(build, /firstStep/);
  recipe.fields = {};
  recipe.steps = [];
  assert.throws(build, /firstStep/);
});

test("recipes-only HTML imports independent recipes, authors and preparation in order", () => {
  const { recipe } = builderRecipe();
  recipe.values.authorName = "Автор </script>";
  recipe.values.authorURL = "https://example.com/author";
  const second = builderRecipe().recipe;
  second.values.id = JSON.parse(read("_data/roaster_inline_example.json")).recipes[1].id;
  second.values.recipeName = "V60 iced";
  const profile = buildProfile(null, [], [recipe, second]);
  assert.deepEqual(Object.keys(profile), ["schemaVersion", "recipes"]);
  assert.equal(profile.schemaVersion, "0.6");
  const html = htmlBlock(profile);
  assert.equal(html.match(/<\/script>/g).length, 1);
  const parsed = inspectProfile(html.slice(html.indexOf("{"), html.lastIndexOf("}") + 1));
  assert.equal(parsed.coffee, undefined);
  assert.deepEqual(parsed.recipes.map(item => item.name), ["V60", "V60 iced"]);
  assert.deepEqual(parsed.recipes[0].author, { name: "Автор </script>", url: "https://example.com/author" });
  assert.equal(parsed.recipes[0].steps[0].action, "attachFilter");
});

test("recipes-only mode requires a recipe and checks IDs, author links and preparation", () => {
  const { recipe } = builderRecipe();
  recipe.fields = {};
  assert.throws(() => buildProfile(null, [], []), /missingRecipe/);
  assert.throws(() => buildProfile(null, [], [recipe, recipe]), /duplicateID/);
  recipe.values.authorURL = "http://example.com";
  assert.throws(() => buildProfile(null, [], [recipe]), /https/);
  recipe.values.authorURL = "";
  recipe.preparation[0].fields = {};
  recipe.preparation[0].values.action = "";
  assert.throws(() => buildProfile(null, [], [recipe]), /requiredField/);
});

test("coffee mode retains required details, optional recipes and exact references", () => {
  const { recipe, build } = builderRecipe();
  const profile = build();
  assert.deepEqual(profile.coffee[0].recipeIds, [recipe.values.id]);
  const coffee = { values: { ...profile.coffee[0] }, fields: {} };
  const single = buildProfile(coffee, [], []);
  assert.equal(single.recipes, undefined);
  assert.equal(single.coffee[0].recipeIds, undefined);
  assert.ok(inspectProfile(JSON.stringify(single)).coffee);
  for (const field of ["name", "roaster"]) {
    assert.throws(() => buildProfile({ ...coffee, values: { ...coffee.values, [field]: "" } }, [], [recipe]), /requiredField/);
  }
});

test("0.8 keeps ordered coffee references, independent recipes and alternative filters", () => {
  const doc = JSON.parse(read("assets/roasters/developer/mixed-profile-0.8.json"));
  const check = () => inspectProfile(JSON.stringify(doc));
  const [a, b] = doc.coffee;
  const [g, r] = doc.recipes;
  assert.equal(check().coffees.length, 2);
  assert.equal(check().coffee, undefined);
  assert.deepEqual(check().recipes[0].recommendedFor.coffeeIds, [b.id, a.id]);
  a.recipeIds = [g.id];
  assert.equal(check().recipes.length, 2);
  b.recipeIds = [r.id, r.id];
  assert.throws(check, /refs/);
  delete b.recipeIds;
  g.recommendedFor.coffeeIds.push(a.id.toUpperCase());
  assert.throws(check, /refs/);
  g.recommendedFor.coffeeIds = [r.id];
  assert.throws(check, /refs/);
  delete g.recommendedFor.coffeeIds;
  assert.equal(check().recipes[0].recommendedFor.filters.length, 2);
  g.recommendedFor.filters = [{}];
  assert.ok(check().errors);
  g.recommendedFor = { bean: { country: ["ET"] } };
  assert.ok(check().errors);
  doc.schemaVersion = "0.7";
  assert.equal(check().recipes.length, 2);
  b.id = a.id;
  assert.throws(check, /duplicateID/);
});

test("builder chooses the oldest compatible simple format and 0.8 for mixed documents", () => {
  const { recipe } = builderRecipe();
  const demo = JSON.parse(read("assets/roasters/developer/mixed-profile-0.8.json"));
  const lots = demo.coffee.map(values => ({ values, origins: [] }));
  recipe.preparation = [];
  assert.equal(buildProfile(null, [], [recipe]).schemaVersion, "0.5");
  recipe.filters = demo.recipes[0].recommendedFor.filters.slice(0, 1);
  const legacy = buildProfile(null, [], [recipe]);
  assert.equal(legacy.schemaVersion, "0.5");
  assert.deepEqual(legacy.recipes[0].recommendedFor, recipe.filters[0]);
  recipe.links = ["", "coffee"];
  recipe.filters = demo.recipes[0].recommendedFor.filters;
  const doc = buildProfile(lots, [], [recipe]);
  assert.equal(doc.schemaVersion, "0.8");
  assert.deepEqual(inspectProfile(JSON.stringify(doc)).recipes[0].recommendedFor,
    { coffeeIds: [lots[1].values.id], filters: recipe.filters });
  assert.ok(doc.coffee.every(lot => !lot.recipeIds));
  recipe.links = ["both", "recipe"];
  const both = buildProfile(lots, [], [recipe]);
  assert.deepEqual(both.coffee.map(lot => lot.recipeIds), [[recipe.values.id], [recipe.values.id]]);
  recipe.links = [""];
  delete recipe.filters;
  assert.equal(buildProfile([lots[0]], [], [recipe]).schemaVersion, "0.8");
});
