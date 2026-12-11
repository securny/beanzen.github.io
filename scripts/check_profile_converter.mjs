import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import validate from "../assets/js/brew-profile-0.7.validator.mjs";
import { convertProfile, profileSizeLimit } from "../assets/js/profile-converter.mjs";

const example = name => readFileSync(new URL(`../assets/developers/examples/${name}.json`, import.meta.url), "utf8");
const beanzen = example("beanzen");
const machineFormats = ["gaggiuino", "gaggimate", "decent"];

for (const format of machineFormats) {
  test(`${format}: valid Beanzen import and original JSON recovery`, () => {
    const native = example(format);
    const imported = convertProfile(native, format, "beanzen");
    assert.ok(validate(imported.profile), JSON.stringify(validate.errors));
    const restored = convertProfile(JSON.stringify(imported.profile), "beanzen", format);
    assert.equal(restored.restored, true);
    assert.deepEqual(restored.profile, JSON.parse(native));

    imported.profile.recipes[0].name += " (edited)";
    const edited = convertProfile(JSON.stringify(imported.profile), "beanzen", format);
    assert.equal(edited.restored, false);
    assert.ok(edited.changes.some(change => change.path.includes("extensions")));
    const reread = convertProfile(JSON.stringify(edited.profile), format, "beanzen");
    assert.equal(reread.profile.recipes[0].name, imported.profile.recipes[0].name);
  });

  test(`Beanzen to ${format}: pump targets survive a fresh export`, () => {
    const output = convertProfile(beanzen, "beanzen", format);
    const reread = convertProfile(JSON.stringify(output.profile), format, "beanzen");
    const recipe = reread.profile.recipes[0];
    assert.deepEqual(recipe.steps.map(step => step.time), [0, undefined]);
    assert.equal(recipe.steps[0].duration, 8);
    assert.equal(recipe.steps[0].target.flow, 2.5);
    assert.equal(recipe.steps[1].target.pressure, 9);
    assert.ok(validate(reread.profile), JSON.stringify(validate.errors));
  });
}

test("reports the exact ramp and sensor exit that Decent changes", () => {
  const { profile, changes } = convertProfile(beanzen, "beanzen", "decent");
  assert.deepEqual(profile.steps[0].exit, { type: "pressure", condition: "over", value: "4" });
  assert.equal(profile.steps[1].transition, "smooth");
  assert.ok(changes.some(({ path, from, to }) => path.endsWith("until.flow.gt") && from === 3.5 && to === undefined));
  assert.ok(changes.some(({ path, from, to }) => path.endsWith("ramp.shape") && from === "ease-out" && to === "smooth"));
});

test("the public Beanzen examples validate against the current schema", () => {
  for (const name of ["beanzen", "filter", "brew-history"]) {
    assert.ok(validate(JSON.parse(example(name))), `${name}: ${JSON.stringify(validate.errors)}`);
  }
});

test("reads a legacy Beanzen 0.6 profile with flat comparisons", () => {
  const legacy = JSON.parse(beanzen);
  legacy.schemaVersion = "0.6";
  legacy.recipes[0].steps[0].until = {pressureAbove: 4, flowAbove: 3.5};
  legacy.recipes[0].steps[1].time = 8;
  const {profile} = convertProfile(JSON.stringify(legacy), "beanzen", "gaggiuino");
  assert.equal(profile.phases[0].stopConditions.pressureAbove, 4);
  assert.equal(profile.phases[0].stopConditions.flowAbove, 3.5);
});

test("GaggiMate preserves adaptive setpoints, water/weight ramps, inclusive exits, and ratios", () => {
  const native = JSON.parse(example("gaggimate"));
  const [first, second] = native.phases;
  first.targets.push({type: "flow", operator: "lte", value: 1.5});
  first.transition = {type: "ease-in", target: "pumped", duration: 12, adaptive: true};
  second.pump.pressure = -1;
  second.transition = {type: "instant", duration: 0, adaptive: true};
  second.targets = [{type: "ratio", operator: "gte", value: 2}];
  const imported = convertProfile(JSON.stringify(native), "gaggimate", "beanzen");
  const recipe = imported.profile.recipes[0];
  assert.deepEqual(recipe.steps[0].until, {pressure: {gte: 3}, flow: {lte: 1.5}});
  assert.equal(recipe.steps[0].ramp.volume, 12);
  assert.equal(recipe.steps[1].target.pressure, "current");
  assert.equal(recipe.steps[1].target.brewRatio, 2);
  recipe.name += " edited";
  recipe.steps[0].ramp = {shape: "ease-in", weight: 6};
  const output = convertProfile(JSON.stringify(imported.profile), "beanzen", "gaggimate").profile;
  assert.equal(output.phases[0].transition.target, "volumetric");
  assert.equal(output.phases[0].transition.duration, 6);
  assert.deepEqual(output.phases[0].targets, first.targets);
  assert.equal(output.phases[1].pump.pressure, -1);
  assert.equal(output.phases[1].transition.adaptive, true);
  assert.deepEqual(output.phases[1].targets, second.targets);
  assert.throws(() => convertProfile(JSON.stringify(imported.profile), "beanzen", "gaggiuino"), {
    code: "unsupported", path: "steps[1].target.pressure",
  });
});

test("converts cumulative weight from a known dose and reports destination volume limits", () => {
  const input = JSON.parse(beanzen);
  const recipe = input.recipes[0];
  recipe.volume = 70;
  recipe.steps[0].until.volume = 18;
  recipe.steps[1].target.brewRatio = 2;
  recipe.steps[1].ramp = {shape: "smooth"};
  const gaggiuino = convertProfile(JSON.stringify(input), "beanzen", "gaggiuino");
  assert.equal(gaggiuino.profile.globalStopConditions.waterPumped, 70);
  assert.equal(gaggiuino.profile.phases[0].stopConditions.waterPumpedInPhase, 18);
  assert.equal(gaggiuino.profile.phases[1].stopConditions.weight, 36);
  const reread = convertProfile(JSON.stringify(gaggiuino.profile), "gaggiuino", "beanzen").profile.recipes[0];
  assert.equal(reread.volume, 70);
  assert.equal(reread.steps[0].until.volume, 18);
  const decent = convertProfile(JSON.stringify(input), "beanzen", "decent");
  assert.equal(decent.profile.steps[1].transition, "smooth");
  assert.equal(decent.profile.target_volume, "70");
  assert.ok(decent.changes.some(change => change.path === "target_volume"));
  const gaggimate = convertProfile(JSON.stringify(input), "beanzen", "gaggimate");
  assert.ok(gaggimate.changes.some(({path, from, to}) => path === "volume" && from === 70 && to === undefined));
  assert.ok(gaggimate.profile.phases[1].targets.some(({type, value}) => type === "ratio" && value === 2));
});

test("rejects malformed, oversized, incompatible and non-contiguous inputs", () => {
  assert.throws(() => convertProfile("{", "decent", "beanzen"), { code: "json" });
  assert.throws(() => convertProfile(" ".repeat(profileSizeLimit + 1), "decent", "beanzen"), { code: "size" });
  assert.throws(() => convertProfile('{"phases":[]}', "gaggimate", "decent"), { code: "route" });
  assert.throws(() => convertProfile('{"recipes":[]}', "beanzen", "gaggiuino"), { code: "schema" });
  assert.throws(() => convertProfile(example("brew-history"), "beanzen", "decent"), { code: "method" });

  const profile = JSON.parse(beanzen);
  profile.recipes[0].steps[1].time = 10;
  assert.throws(() => convertProfile(JSON.stringify(profile), "beanzen", "gaggiuino"), {
    code: "unsupported", path: "steps[0].time",
  });
  profile.recipes[0].steps[1].time = 8;
  delete profile.recipes[0].brewTemperature;
  for (const format of machineFormats) {
    assert.throws(() => convertProfile(JSON.stringify(profile), "beanzen", format), { code: "unsupported" });
  }
});
