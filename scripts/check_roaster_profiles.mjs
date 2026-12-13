import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { inspectProfile } from "../assets/js/profile-check.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("accepts existing coffee and catalog QR profiles", () => {
  const demo = JSON.parse(read("_data/roaster_inline_example.json"));
  assert.equal(demo.schemaVersion, "0.5");
  const catalog = inspectProfile(JSON.stringify({ schemaVersion: demo.schemaVersion, recipes: demo.recipes }));
  assert.deepEqual(catalog.recipes.map(recipe => recipe.name), ["Demo V60", "Demo French press"]);
  assert.equal(catalog.coffee, undefined);
  for (const schemaVersion of ["0.5", "0.6", "0.7"]) {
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
  assert.throws(() => inspectProfile(filter.replace('"0.7"', '"0.8"')), /version/);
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
