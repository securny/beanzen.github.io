// Decent Espresso DE1app and Decaid profile JSON v2.
// https://pyde1.readthedocs.io/en/stable/profile_json.html
// https://decentespresso.com/docs/de1_manual
const exitOperators = {over: "gt", under: "lt"};

const defaultLimiterRange = 0.6;
const maxDuration = 127;
const maxFrameVolume = 1023;
// DE1 uses an unsigned fixed-point byte with four fractional bits.
const maxDE1Setpoint = 255 / 16;
const maxNativeSetpoint = 25.5;

function nativeNumber(ctx, value, path, options = {}) {
  const empty = value == null || value === "";
  return ctx.number(empty ? undefined : value, path, { ...options, strings: true });
}

function readExit(ctx, value, path, until) {
  const exit = ctx.record(value, path);
  const operator = Object.hasOwn(exitOperators, exit.condition) ? exitOperators[exit.condition] : undefined;
  if (!operator) ctx.fail(path);
  if (exit.type === "power") {
    const threshold = nativeNumber(ctx, exit.value, `${path}.value`);
    ctx.change(path, `${exit.type} ${exit.condition} ${threshold}`, undefined);
    return;
  }
  if (exit.type !== "pressure" && exit.type !== "flow") ctx.fail(path);
  until[exit.type] = {[operator]: nativeNumber(ctx, exit.value, `${path}.value`, {max: maxNativeSetpoint})};
}

// DE1app interprets asterisks and square brackets in names as beeps and prompts.
function plainStepName(name) {
  return name.replaceAll("*", "＊").replaceAll("[", "［").replaceAll("]", "］");
}

function readStep(ctx, value, path) {
  const source = ctx.record(value, path);
  const mode = source.pump_mode ?? source.PumpMode ?? source.Mode;
  if (mode != null && !["", "0", "legacy"].includes(String(mode).toLowerCase())) {
    ctx.fail(`${path}.pump_mode`);
  }
  const pump = source.pump;
  if (pump !== "pressure" && pump !== "flow") ctx.fail(`${path}.pump`);
  const transition = source.transition;
  if (transition !== "fast" && transition !== "smooth") ctx.fail(`${path}.transition`);
  const sensor = source.sensor;
  if (sensor !== "coffee" && sensor !== "water") ctx.fail(`${path}.sensor`);
  if (sensor === "water") ctx.change(`${path}.sensor`, sensor, undefined);

  const duration = nativeNumber(ctx, source.seconds, `${path}.seconds`, { max: maxDuration });
  const step = {
    target: {
      [pump]: nativeNumber(ctx, source[pump], `${path}.${pump}`, { max: maxNativeSetpoint }),
      temperature: nativeNumber(ctx, source.temperature, `${path}.temperature`, { max: 100 })
    }
  };
  if (duration > 0) step.duration = duration;
  else ctx.change(`${path}.seconds`, duration, undefined);
  if (transition === "smooth") {
    step.ramp = {shape: "smooth"};
  }
  const comment = ctx.text(source.name, `${path}.name`);
  if (comment) {
    step.comment = plainStepName(comment);
    ctx.change(`${path}.name`, comment, step.comment);
  }
  const weight = nativeNumber(ctx, source.weight, `${path}.weight`, { fallback: 0 });
  if (weight > 0) step.target.weight = weight;

  const until = {};
  const volume = nativeNumber(ctx, source.volume, `${path}.volume`, { max: maxFrameVolume });
  if (volume > 0) until.volume = volume;
  if (source.exit != null) readExit(ctx, source.exit, `${path}.exit`, until);
  if (Object.keys(until).length) step.until = until;

  if (source.limiter != null) {
    const limiter = ctx.record(source.limiter, `${path}.limiter`);
    const value = nativeNumber(ctx, limiter.value, `${path}.limiter.value`, { max: maxNativeSetpoint });
    const range = nativeNumber(ctx, limiter.range, `${path}.limiter.range`, { max: maxNativeSetpoint });
    if (value > 0) {
      step.limit = { [pump === "pressure" ? "flow" : "pressure"]: value };
      ctx.change(`${path}.limiter.range`, range, undefined);
    }
  }
  return step;
}

export function readDecent(profile, ctx) {
  ctx.record(profile, "profile");
  if (![2, "2", "2.0", "2.1"].includes(profile.version)) ctx.fail("version");
  const name = ctx.text(profile.title, "title");
  if (!name.trim()) ctx.fail("title");
  const beverage = ctx.text(profile.beverage_type, "beverage_type");
  if (beverage && beverage !== "espresso") ctx.fail("beverage_type");
  const recipe = { name, method: "espresso", steps: [] };
  const author = ctx.text(profile.author, "author");
  const notes = ctx.text(profile.notes, "notes");
  if (author) recipe.author = { name: author };
  if (notes) recipe.notes = notes;
  const weight = nativeNumber(ctx, profile.target_weight, "target_weight", { fallback: 0 });
  if (weight > 0) recipe.finalWeight = weight;

  const tank = nativeNumber(ctx, profile.tank_temperature, "tank_temperature");
  const volume = nativeNumber(ctx, profile.target_volume, "target_volume", { fallback: 0 });
  const countStart = nativeNumber(ctx, profile.target_volume_count_start, "target_volume_count_start");
  if (!Number.isSafeInteger(countStart)) ctx.fail("target_volume_count_start");
  if (tank > 0) ctx.change("tank_temperature", tank, undefined);
  if (volume > 0) {
    recipe.volume = volume;
    if (countStart > 0) ctx.change("target_volume_count_start", countStart, 0);
    if (weight > 0) ctx.change("target_volume", "fallback → " + volume, volume);
  }

  ctx.list(profile.steps, "steps").forEach((value, index) => {
    const step = readStep(ctx, value, `steps[${index}]`);
    if (index === 0) step.time = 0;
    recipe.steps.push(step);
  });
  return recipe;
}

function writeTemperature(ctx, target, brewTemperature, path) {
  if (target.temperature !== undefined) return target.temperature;
  if (brewTemperature !== undefined) return brewTemperature;
  return ctx.fail(`${path}.target.temperature`);
}

function writeExit(ctx, step, path) {
  let exit;
  for (const {type, operator, value, path: exitPath} of ctx.sensorExits(step, path)) {
    if (exit) {
      ctx.change(exitPath, value, undefined);
    } else {
      ctx.number(value, exitPath, {max: maxDE1Setpoint});
      const strict = operator.slice(0, 2);
      ctx.change(exitPath, `${operator} ${value}`, `${strict} ${value}`);
      exit = {type, condition: strict === "gt" ? "over" : "under", value: String(value)};
    }
  }
  return exit;
}

function writeStep(ctx, step, brewTemperature, index) {
  const path = `steps[${index}]`;
  const target = step.target ?? {};
  const pump = target.pressure !== undefined ? "pressure" : "flow";
  const opposite = pump === "pressure" ? "flow" : "pressure";
  let setpoint = target[pump];
  if (setpoint === undefined && step.action === "wait") {
    setpoint = 0;
    ctx.change(`${path}.target.flow`, undefined, setpoint);
  }
  if (setpoint === "current") ctx.fail(`${path}.target.${pump}`);
  ctx.number(setpoint, `${path}.target.${pump}`, { max: maxDE1Setpoint });
  if (setpoint > 0 && setpoint < 1 / 32) ctx.fail(`${path}.target.${pump}`);
  const duration = ctx.number(step.duration, `${path}.duration`, { max: maxDuration });
  if (duration < 0.05) ctx.fail(`${path}.duration`);
  const volume = ctx.number(step.until?.volume, `${path}.until.volume`, { fallback: 0, max: maxFrameVolume });
  if (volume > 0 && volume < 0.5) ctx.fail(`${path}.until.volume`);
  if (target.weight === 0) ctx.fail(`${path}.target.weight`);
  const originalName = step.comment || step.action || "";
  const name = plainStepName(originalName);
  if (name !== originalName) ctx.change(`${path}.comment`, originalName, name);
  if (step.action) ctx.change(`${path}.action`, step.action, undefined);

  const result = {
    name,
    temperature: String(writeTemperature(ctx, target, brewTemperature, path)),
    sensor: "coffee",
    pump,
    transition: step.ramp ? "smooth" : "fast",
    [pump]: String(setpoint),
    [opposite]: "",
    seconds: String(duration),
    volume: String(volume),
    weight: String(target.weight ?? 0)
  };
  if (step.ramp) {
    ctx.change(`${path}.ramp.shape`, step.ramp.shape, "smooth");
    // One full-frame ramp keeps the original early exits and per-frame volume counter.
    if (step.ramp.duration !== undefined) ctx.change(`${path}.ramp.duration`, step.ramp.duration, duration);
    for (const field of ["weight", "volume"]) {
      if (step.ramp[field] !== undefined) {
        ctx.change(`${path}.ramp.${field}`, step.ramp[field], undefined);
        ctx.change(`${path}.ramp.duration`, undefined, duration);
      }
    }
    if (step.ramp.from) {
      ctx.change(`${path}.ramp.from.${pump}`, step.ramp.from[pump], undefined);
    }
  }
  const exit = writeExit(ctx, step, path);
  if (exit) result.exit = exit;

  const limit = step.limit?.[opposite];
  if (limit !== undefined) {
    ctx.number(limit, `${path}.limit.${opposite}`, { max: maxDE1Setpoint });
    if (limit < 1 / 32) ctx.fail(`${path}.limit.${opposite}`);
    ctx.change(`${path}.limiter.range`, undefined, defaultLimiterRange);
    result.limiter = { value: String(limit), range: String(defaultLimiterRange) };
  }
  return result;
}

export function writeDecent(recipe, ctx) {
  let name = ctx.text(recipe.name, "name");
  if (!name.trim()) {
    ctx.change("name", recipe.name, "Beanzen");
    name = "Beanzen";
  }
  if (recipe.dose !== undefined) ctx.change("dose", recipe.dose, undefined);
  if (recipe.finalWeight !== undefined && recipe.volume !== undefined) {
    ctx.change("target_volume", recipe.volume, `fallback → ${recipe.volume}`);
  }
  for (const [key, value] of Object.entries(recipe.author ?? {})) {
    if (key !== "name") ctx.change(`author.${key}`, value, undefined);
  }
  return {
    title: name,
    author: recipe.author?.name ?? "",
    notes: recipe.notes ?? "",
    beverage_type: "espresso",
    steps: recipe.steps.map((step, index) => writeStep(ctx, step, recipe.brewTemperature, index)),
    tank_temperature: "0",
    target_weight: String(recipe.finalWeight ?? 0),
    target_volume: String(recipe.volume ?? 0),
    target_volume_count_start: "0",
    legacy_profile_type: "settings_2c",
    type: "advanced",
    version: "2"
  };
}
