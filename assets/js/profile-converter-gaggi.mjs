const CONTROLS = ["pressure", "flow"];
const GAGGIUINO_EXITS = {
  pressureAbove: ["pressure", "gt"], pressureBelow: ["pressure", "lt"],
  flowAbove: ["flow", "gt"], flowBelow: ["flow", "lt"],
};
const RAMP_SHAPES = ["linear", "ease-in", "ease-out", "ease-in-out"];
const GAGGIMATE_RAMP_BASIS = {time: "duration", volumetric: "weight", pumped: "volume"};
const GAGGIMATE_CONTROL_MAXIMUM = {pressure: 12, flow: 15};
const GAGGIUINO_CURVES = {
  instant: "INSTANT",
  linear: "LINEAR",
  "ease-in": "EASE_IN",
  "ease-out": "EASE_OUT",
  "ease-in-out": "EASE_IN_OUT",
};
const EASING_FORMULAS = {
  "ease-in": ["t²", "t^1.675"],
  "ease-out": ["1 − (1 − t)²", "1 − (1 − t)^1.675"],
  "ease-in-out": ["2t² (t < ½), 1 − 2(1 − t)² (t ≥ ½)", "½(sin((t − ½)π) + 1)"],
};
const MAX_MILLISECONDS = 2 ** 31 - 1;

function choice(value, options, path, ctx, fallback) {
  if (value === undefined) value = fallback;
  if (!options.includes(value)) ctx.fail(path);
  return value;
}

function optionalObject(value, path, ctx) {
  return value === undefined ? {} : ctx.record(value, path);
}

function flag(value, path, ctx, fallback = false) {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") ctx.fail(path);
  return value;
}

function activeNumber(value, path, ctx, options) {
  return ctx.number(value, path, {fallback: 0, ...options}) || undefined;
}

function retainUnmapped(record, keys, path, ctx) {
  for (const [key, value] of Object.entries(record)) {
    if (keys.includes(key)) continue;
    const field = path ? `${path}.${key}` : key;
    ctx.change(field, value !== null && typeof value === "object" ? "[…]" : value, undefined);
  }
}

function nameFor(recipe, ctx) {
  if (recipe.name?.trim()) return recipe.name;
  const name = "Beanzen espresso";
  ctx.change("name", recipe.name, name);
  return name;
}

function temperatureFor(value, path, ctx) {
  if (Array.isArray(value)) {
    const chosen = Math.round(((value[0] + value[1]) / 2) * 100) / 100;
    ctx.change(path, value.join("–"), chosen);
    value = chosen;
  }
  const temperature = ctx.number(value, path, {max: 100});
  if (temperature === 0) ctx.fail(path);
  return temperature;
}

function brewTemperatureFor(recipe, ctx) {
  if (recipe.brewTemperature !== undefined) {
    return temperatureFor(recipe.brewTemperature, "brewTemperature", ctx);
  }
  if (recipe.steps.some(step => step.target?.temperature === undefined)) {
    ctx.fail("brewTemperature");
  }
  const temperature = temperatureFor(recipe.steps[0].target.temperature, "steps[0].target.temperature", ctx);
  ctx.change("brewTemperature", undefined, temperature);
  return temperature;
}

function brewComment(step, path, ctx) {
  if (!step.action) return step.comment ?? "";
  ctx.change(`${path}.action`, step.action, undefined);
  return step.comment && step.comment !== step.action ? `${step.action} · ${step.comment}` : step.action;
}

function readComment(value, path, ctx) {
  const comment = ctx.text(value, path);
  const characters = [...comment];
  if (characters.length <= 500) return comment;
  const shortened = characters.slice(0, 500).join("");
  ctx.change(path, comment, shortened);
  return shortened;
}

function controlFor(step) {
  return step.target?.pressure !== undefined ? "pressure"
    : step.target?.flow !== undefined ? "flow" : undefined;
}

function otherControl(control) {
  return control === "pressure" ? "flow" : "pressure";
}

function limitFor(step, control, path, ctx) {
  const limit = step.limit?.[control];
  if (limit === 0) ctx.fail(`${path}.limit.${control}`);
  return limit ?? 0;
}

function durationMilliseconds(seconds, path, ctx) {
  const exact = seconds * 1000;
  const milliseconds = Math.round(exact);
  if (!(milliseconds > 0 && milliseconds <= MAX_MILLISECONDS)) ctx.fail(path);
  if (milliseconds / 1000 !== seconds) ctx.change(path, seconds, milliseconds / 1000);
  return milliseconds;
}

function readMilliseconds(value, path, ctx) {
  const milliseconds = ctx.number(value, path, {fallback: 0, min: -1, max: MAX_MILLISECONDS});
  if (!Number.isInteger(milliseconds)) ctx.fail(path);
  return Math.max(0, milliseconds);
}

function reportGaggiuinoCurve(shape, path, ctx, importing) {
  const formulas = EASING_FORMULAS[shape];
  if (!formulas) return;
  const beanzen = `${shape} (p = ${formulas[0]})`;
  const gaggiuino = `${GAGGIUINO_CURVES[shape]} (p = ${formulas[1]})`;
  ctx.change(path, ...(importing ? [gaggiuino, beanzen] : [beanzen, gaggiuino]));
}

function readGaggiuinoPhase(value, index, ctx) {
  const path = `phases[${index}]`;
  const phase = ctx.record(value, path);
  const skip = flag(phase.skip, `${path}.skip`, ctx);

  const type = choice(phase.type, ["PRESSURE", "FLOW"], `${path}.type`, ctx);
  const control = type.toLowerCase();
  const limitControl = otherControl(control);
  const rawTarget = ctx.record(phase.target, `${path}.target`);
  const stop = optionalObject(phase.stopConditions, `${path}.stopConditions`, ctx);
  const target = {[control]: ctx.number(rawTarget.end, `${path}.target.end`)};
  const step = {target};
  const comment = readComment(phase.name, `${path}.name`, ctx);
  if (comment) step.comment = comment;
  const restriction = activeNumber(phase.restriction, `${path}.restriction`, ctx);
  if (restriction !== undefined) step.limit = {[limitControl]: restriction};
  const temperature = activeNumber(phase.waterTemperature, `${path}.waterTemperature`, ctx, {max: 100});
  if (temperature !== undefined) target.temperature = temperature;
  const weight = activeNumber(stop.weight, `${path}.stopConditions.weight`, ctx);
  if (weight !== undefined) target.weight = weight;

  const duration = readMilliseconds(stop.time, `${path}.stopConditions.time`, ctx);
  if (duration > 0) step.duration = duration / 1000;
  for (const [field, [type, operator]] of Object.entries(GAGGIUINO_EXITS)) {
    const threshold = activeNumber(stop[field], `${path}.stopConditions.${field}`, ctx);
    if (threshold !== undefined) ((step.until ??= {})[type] ??= {})[operator] = threshold;
  }
  const volume = activeNumber(stop.waterPumpedInPhase, `${path}.stopConditions.waterPumpedInPhase`, ctx);
  if (volume !== undefined) (step.until ??= {}).volume = volume;

  const durationMs = readMilliseconds(rawTarget.time, `${path}.target.time`, ctx);
  const curve = choice(rawTarget.curve, Object.values(GAGGIUINO_CURVES), `${path}.target.curve`, ctx, "INSTANT");
  const start = ctx.number(rawTarget.start, `${path}.target.start`, {fallback: 0, min: -1});
  if (start < 0 && start !== -1) ctx.fail(`${path}.target.start`);
  if (curve !== "INSTANT" && durationMs > 0) {
    const shape = curve.toLowerCase().replaceAll("_", "-");
    reportGaggiuinoCurve(shape, `${path}.target.curve`, ctx, true);
    step.ramp = {shape, duration: durationMs / 1000};
    if (start > 0) step.ramp.from = {[control]: start};
  }

  const rampVolume = activeNumber(rawTarget.volume, `${path}.target.volume`, ctx);
  if (rampVolume !== undefined) ctx.change(`${path}.target.volume`, rampVolume, undefined);
  // Gen 3 can also use shot-wide pumped water, dose, yield, and ratio per phase.
  for (const key of ["waterPumped", "coffeeIn", "coffeeOut", "ratio"]) {
    const threshold = activeNumber(stop[key], `${path}.stopConditions.${key}`, ctx);
    if (threshold !== undefined) ctx.change(`${path}.stopConditions.${key}`, threshold, undefined);
  }
  retainUnmapped(rawTarget, ["start", "end", "curve", "time", "volume"], `${path}.target`, ctx);
  retainUnmapped(stop, ["time", "weight", ...Object.keys(GAGGIUINO_EXITS), "waterPumpedInPhase", "waterPumped", "coffeeIn", "coffeeOut", "ratio"], `${path}.stopConditions`, ctx);
  retainUnmapped(phase, ["skip", "type", "target", "name", "restriction", "waterTemperature", "stopConditions"], path, ctx);
  if (skip) {
    ctx.change(`${path}.skip`, true, undefined);
    return undefined;
  }
  return step;
}

export function readGaggiuino(value, ctx) {
  const profile = ctx.record(value, "profile");
  const name = ctx.text(profile.name, "name");
  if (!name.trim()) ctx.fail("name");
  const machineRecipe = optionalObject(profile.recipe, "recipe", ctx);
  const end = optionalObject(profile.globalStopConditions, "globalStopConditions", ctx);
  const recipe = {name, method: "espresso", steps: []};
  const temperature = activeNumber(profile.waterTemperature, "waterTemperature", ctx, {max: 100});
  if (temperature !== undefined) recipe.brewTemperature = temperature;
  const dose = activeNumber(machineRecipe.coffeeIn, "recipe.coffeeIn", ctx, {max: 1000});
  if (dose !== undefined) recipe.dose = dose;
  const stopWeight = activeNumber(end.weight, "globalStopConditions.weight", ctx);
  const coffeeOut = activeNumber(machineRecipe.coffeeOut, "recipe.coffeeOut", ctx);
  const ratio = activeNumber(machineRecipe.ratio, "recipe.ratio", ctx);
  if (stopWeight !== undefined || coffeeOut !== undefined) recipe.finalWeight = stopWeight ?? coffeeOut;
  if (stopWeight !== undefined) ctx.change("globalStopConditions.weight", stopWeight, undefined);
  if (stopWeight !== undefined && coffeeOut !== undefined && stopWeight !== coffeeOut) {
    ctx.change("recipe.coffeeOut", coffeeOut, stopWeight);
  }
  if (ratio !== undefined) {
    if (dose !== undefined && recipe.finalWeight !== undefined && Math.abs(ratio - recipe.finalWeight / dose) > 0.01) {
      ctx.change("recipe.ratio", ratio, undefined);
    } else {
      recipe.brewRatio = ratio;
    }
  }

  ctx.list(profile.phases, "phases").forEach((value, index) => {
    const step = readGaggiuinoPhase(value, index, ctx);
    if (!step) return;
    if (!recipe.steps.length) step.time = 0;
    recipe.steps.push(step);
  });
  if (!recipe.steps.length) ctx.fail("phases");

  const totalTime = readMilliseconds(end.time, "globalStopConditions.time", ctx);
  if (totalTime) ctx.change("globalStopConditions.time", totalTime, undefined);
  const totalWater = activeNumber(end.waterPumped, "globalStopConditions.waterPumped", ctx);
  if (totalWater !== undefined) recipe.volume = totalWater;
  retainUnmapped(end, ["weight", "time", "waterPumped"], "globalStopConditions", ctx);
  retainUnmapped(machineRecipe, ["coffeeIn", "coffeeOut", "ratio"], "recipe", ctx);
  retainUnmapped(profile, ["name", "waterTemperature", "phases", "globalStopConditions", "recipe"], "", ctx);
  return recipe;
}

export function writeGaggiuino(recipe, ctx) {
  const name = nameFor(recipe, ctx);
  const waterTemperature = brewTemperatureFor(recipe, ctx);
  if (recipe.notes) ctx.change("notes", recipe.notes, undefined);
  if (recipe.author) ctx.change("author", recipe.author.name ?? "[…]", undefined);
  const phases = recipe.steps.map((step, index) => {
    const path = `steps[${index}]`;
    const control = controlFor(step) ?? "flow";
    const setpoint = step.target?.[control] ?? 0;
    if (setpoint === "current") ctx.fail(`${path}.target.${control}`);
    const target = {start: 0, end: setpoint, curve: "INSTANT", time: 0};
    if (step.ramp) {
      const {shape, duration} = timeRamp(step, path, ctx);
      target.curve = GAGGIUINO_CURVES[shape];
      reportGaggiuinoCurve(shape, `${path}.ramp.shape`, ctx, false);
      target.time = durationMilliseconds(duration, `${path}.ramp.duration`, ctx);
      const start = step.ramp.from?.[control];
      if (start === 0) ctx.change(`${path}.ramp.from.${control}`, 0, undefined);
      target.start = start ?? 0;
    }
    const stopConditions = {time: step.duration === undefined ? 0 : durationMilliseconds(step.duration, `${path}.duration`, ctx)};
    for (const [field, [type, strict]] of Object.entries(GAGGIUINO_EXITS)) {
      const comparisons = step.until?.[type];
      const exact = comparisons?.[strict];
      const inclusive = comparisons?.[`${strict}e`];
      const threshold = strict === "gt"
        ? Math.min(exact ?? Infinity, inclusive ?? Infinity)
        : Math.max(exact ?? -Infinity, inclusive ?? -Infinity);
      if (threshold === 0) ctx.fail(`${path}.until.${type}`);
      stopConditions[field] = Number.isFinite(threshold) ? threshold : 0;
      if (inclusive !== undefined && inclusive === threshold) {
        ctx.change(`${path}.until.${type}.${strict}e`, `${strict}e ${inclusive}`, `${strict} ${threshold}`);
      }
    }
    if (step.target?.weight === 0) ctx.fail(`${path}.target.weight`);
    stopConditions.weight = step.target?.weight ?? 0;
    stopConditions.waterPumpedInPhase = step.until?.volume ?? 0;
    return {
      name: brewComment(step, path, ctx),
      type: control.toUpperCase(),
      target,
      restriction: limitFor(step, otherControl(control), path, ctx),
      stopConditions,
      skip: false,
      waterTemperature: step.target?.temperature === undefined ? 0
        : temperatureFor(step.target.temperature, `${path}.target.temperature`, ctx),
    };
  });
  const coffeeIn = recipe.dose ?? 0;
  const coffeeOut = recipe.finalWeight ?? 0;
  const fixedRatio = coffeeIn && coffeeOut ? ctx.number(coffeeOut / coffeeIn, "recipe.ratio") : undefined;
  const ratio = fixedRatio ?? recipe.brewRatio ?? 0;
  if (recipe.brewRatio !== undefined && Math.abs(recipe.brewRatio - ratio) > 0.01) {
    ctx.change("brewRatio", recipe.brewRatio, ratio);
  }
  if (recipe.finalWeight !== undefined) ctx.change("globalStopConditions.weight", undefined, coffeeOut);
  return {
    name, waterTemperature, phases,
    globalStopConditions: {time: 0, weight: coffeeOut, waterPumped: recipe.volume ?? 0},
    recipe: {coffeeIn, coffeeOut, ratio},
  };
}

function timeRamp(step, path, ctx) {
  const {shape, duration, weight, volume} = step.ramp;
  const time = duration ?? step.duration;
  if (time === undefined) ctx.fail(`${path}.ramp.duration`);
  if (weight !== undefined) ctx.change(`${path}.ramp.weight`, weight, undefined);
  if (volume !== undefined) ctx.change(`${path}.ramp.volume`, volume, undefined);
  ctx.change(`${path}.ramp.duration`, duration, time);
  const curve = shape === "smooth" ? "linear" : shape;
  ctx.change(`${path}.ramp.shape`, shape, curve);
  return {shape: curve, duration: time};
}

function readGaggiMateTargets(value, path, ctx, dose, step) {
  if (value === undefined) return false;
  if (!Array.isArray(value)) ctx.fail(path);
  let volumetric = false;
  value.forEach((value, index) => {
    const at = `${path}[${index}]`;
    const exit = ctx.record(value, at);
    const type = choice(exit.type, ["pressure", "flow", "pumped", "volumetric", "ratio"], `${at}.type`, ctx);
    const operator = choice(exit.operator, ["gte", "lte"], `${at}.operator`, ctx, "gte");
    const threshold = ctx.number(exit.value, `${at}.value`);
    if (type === "pressure" || type === "flow") {
      const comparisons = ((step.until ??= {})[type] ??= {});
      const combine = operator === "gte" ? Math.min : Math.max;
      comparisons[operator] = combine(comparisons[operator] ?? threshold, threshold);
    } else if (type === "pumped" && operator === "gte" && threshold > 0) {
      const until = step.until ??= {};
      until.volume = Math.min(until.volume ?? Infinity, threshold);
    } else if (type === "volumetric" || type === "ratio") {
      if (threshold > 0) {
        volumetric ||= type === "volumetric" || dose !== undefined;
        if (operator === "gte") {
          const target = step.target ??= {};
          const field = type === "ratio" ? "brewRatio" : "weight";
          target[field] = Math.min(target[field] ?? Infinity, threshold);
        } else {
          ctx.change(at, `${type} ${operator} ${threshold}`, undefined);
        }
      }
    } else {
      ctx.change(`${at}.value`, threshold, undefined);
    }
    retainUnmapped(exit, ["type", "operator", "value"], at, ctx);
  });
  const target = step.target;
  if (target?.weight !== undefined && target.brewRatio !== undefined) {
    const field = dose !== undefined && target.brewRatio * dose < target.weight ? "weight" : "brewRatio";
    ctx.change(`${path}.${field}`, target[field], undefined);
    delete target[field];
  }
  return volumetric;
}

function readGaggiMateTransition(value, control, path, index, step, ctx) {
  const transition = optionalObject(value, path, ctx);
  const shape = choice(transition.type, ["instant", ...RAMP_SHAPES], `${path}.type`, ctx, "instant");
  const basis = choice(transition.target, ["time", "volumetric", "pumped"], `${path}.target`, ctx, "time");
  const duration = ctx.number(transition.duration, `${path}.duration`, {fallback: 0});
  const adaptive = flag(transition.adaptive, `${path}.adaptive`, ctx);
  retainUnmapped(transition, ["type", "target", "duration", "adaptive"], path, ctx);
  if (control !== undefined && step.target[control] === "current" && !adaptive) {
    ctx.change(`${path}.adaptive`, false, true);
  }
  if (shape === "instant" || control === undefined) return;
  if (step.target[control] === "current") {
    ctx.change(`${path}.type`, shape, "instant");
    return;
  }
  const field = GAGGIMATE_RAMP_BASIS[basis];
  step.ramp = {shape};
  if (duration > 0) step.ramp[field] = duration;
  else if (basis === "time" && step.duration !== undefined) step.ramp.duration = step.duration;
  else if (basis !== "time") ctx.change(`${path}.target`, basis, undefined);
  if (index === 0) step.ramp.from = {[control]: 0};
  if (!adaptive && index > 0) ctx.change(`${path}.adaptive`, false, true);
}

function readGaggiMatePump(value, path, index, step, ctx) {
  if (typeof value === "number") {
    const power = ctx.number(value, path, {max: 100});
    if (!Number.isInteger(power)) ctx.fail(path);
    step.action = power === 0 ? "wait" : "pump-power";
    if (power > 0) ctx.change(path, power, undefined);
    return undefined;
  }
  const pump = ctx.record(value, path);
  const control = choice(pump.target, CONTROLS, `${path}.target`, ctx);
  const limitControl = otherControl(control);
  const setpoint = ctx.number(pump[control], `${path}.${control}`, {min: -1});
  const cap = ctx.number(pump[limitControl], `${path}.${limitControl}`, {min: -1, fallback: 0});
  retainUnmapped(pump, ["target", ...CONTROLS], path, ctx);

  if (cap === -1) ctx.change(`${path}.${limitControl}`, cap, undefined);
  else if (cap < 0) ctx.fail(`${path}.${limitControl}`);
  else if (cap > 0) step.limit = {[limitControl]: cap};

  if (setpoint < 0 && setpoint !== -1) ctx.fail(`${path}.${control}`);
  (step.target ??= {})[control] = setpoint === -1 ? (index === 0 ? 0 : "current") : setpoint;
  return control;
}

export function readGaggiMate(value, ctx) {
  const profile = ctx.record(value, "profile");
  const name = ctx.text(profile.label, "label");
  if (!name.trim()) ctx.fail("label");
  const type = choice(profile.type, ["standard", "pro"], "type", ctx);
  if (flag(profile.utility, "utility", ctx)) ctx.fail("utility");
  if (profile.id !== undefined && !/^[A-Za-z0-9_-]*$/.test(ctx.text(profile.id, "id"))) ctx.fail("id");
  flag(profile.favorite, "favorite", ctx);
  flag(profile.selected, "selected", ctx);
  const recipe = {name, method: "espresso", steps: []};
  const notes = ctx.text(profile.description, "description");
  if (notes) recipe.notes = notes;
  const temperature = activeNumber(profile.temperature, "temperature", ctx, {max: 100});
  if (temperature !== undefined) recipe.brewTemperature = temperature;
  const dose = activeNumber(profile.dose, "dose", ctx, {max: 1000});
  if (dose !== undefined) recipe.dose = dose;

  let volumetric = false;
  ctx.list(profile.phases, "phases").forEach((value, index) => {
    const path = `phases[${index}]`;
    const phase = ctx.record(value, path);
    const step = index === 0 ? {time: 0} : {};
    const duration = ctx.number(phase.duration, `${path}.duration`);
    if (duration > 0) step.duration = duration;
    else ctx.change(`${path}.duration`, 0, undefined);
    const control = readGaggiMatePump(phase.pump, `${path}.pump`, index, step, ctx);
    const kind = choice(phase.phase, ["preinfusion", "brew"], `${path}.phase`, ctx, "brew");
    if (kind === "preinfusion") {
      if (step.action) ctx.change(`${path}.phase`, kind, step.action);
      else step.action = kind;
    }
    const valve = choice(phase.valve, [0, 1], `${path}.valve`, ctx, 0);
    if (valve === 0) ctx.change(`${path}.valve`, valve, undefined);
    const comment = readComment(phase.name, `${path}.name`, ctx);
    if (comment) step.comment = comment;
    const temperature = activeNumber(phase.temperature, `${path}.temperature`, ctx, {max: 100});
    if (temperature !== undefined) (step.target ??= {}).temperature = temperature;
    volumetric = readGaggiMateTargets(phase.targets, `${path}.targets`, ctx, dose, step) || volumetric;
    readGaggiMateTransition(phase.transition, control, `${path}.transition`, index, step, ctx);
    retainUnmapped(phase, ["phase", "valve", "name", "duration", "temperature", "pump", "targets", "transition"], path, ctx);
    recipe.steps.push(step);
  });
  const finalWeight = recipe.steps.at(-1).target?.weight;
  if (finalWeight !== undefined) recipe.finalWeight = finalWeight;
  const brewRatio = recipe.steps.at(-1).target?.brewRatio;
  if (brewRatio !== undefined) recipe.brewRatio = brewRatio;
  if (type === "standard" && volumetric) ctx.change("type", "standard", "pro");
  retainUnmapped(profile, ["id", "label", "type", "description", "temperature", "dose", "favorite", "selected", "utility", "phases"], "", ctx);
  return recipe;
}

export function writeGaggiMate(recipe, ctx) {
  const label = nameFor(recipe, ctx);
  const temperature = brewTemperatureFor(recipe, ctx);
  if (recipe.author) ctx.change("author", recipe.author.name ?? "[…]", undefined);
  let dose = recipe.dose;
  if (dose !== undefined && (dose < 1 || dose > 100)) {
    ctx.change("dose", dose, undefined);
    dose = undefined;
  }
  const lastIndex = recipe.steps.length - 1;
  if (lastIndex > 0 && recipe.volume !== undefined) ctx.change("volume", recipe.volume, undefined);
  const phases = recipe.steps.map((step, index) => {
    const path = `steps[${index}]`;
    const control = controlFor(step);
    let pump = 0;
    if (control !== undefined) {
      const limit = otherControl(control);
      const rawSetpoint = step.target[control];
      let setpoint;
      if (rawSetpoint === "current") {
        setpoint = index === 0 ? 0 : -1;
        if (index === 0) ctx.change(`${path}.target.${control}`, "current", setpoint);
      } else {
        setpoint = ctx.number(rawSetpoint, `${path}.target.${control}`, {max: GAGGIMATE_CONTROL_MAXIMUM[control]});
      }
      const cap = ctx.number(limitFor(step, limit, path, ctx), `${path}.limit.${limit}`, {max: GAGGIMATE_CONTROL_MAXIMUM[limit]});
      pump = {target: control, [control]: setpoint, [limit]: cap};
    } else if (step.action !== "wait") {
      ctx.fail(`${path}.action`);
    } else if (step.limit) {
      ctx.fail(`${path}.limit`);
    } else {
      ctx.change(`${path}.valve`, undefined, 1);
    }
    const phase = step.action === "preinfusion" ? "preinfusion" : "brew";
    let name = step.action === "preinfusion" || step.action === "wait"
      ? step.comment ?? step.action : brewComment(step, path, ctx);
    if (!name.trim()) {
      name = `Phase ${index + 1}`;
      ctx.change(`${path}.comment`, step.comment, name);
    }
    const transition = {type: "instant", duration: 0, adaptive: step.target?.[control] === "current" && index > 0};
    if (step.ramp) {
      const {shape, duration, weight, volume} = step.ramp;
      transition.type = shape === "smooth" ? "linear" : shape;
      ctx.change(`${path}.ramp.shape`, shape, transition.type);
      if (weight !== undefined) transition.target = "volumetric";
      else if (volume !== undefined) transition.target = "pumped";
      transition.duration = duration ?? weight ?? volume ?? 0;
      transition.adaptive = true;
      const start = step.ramp.from?.[control];
      if (index === 0) {
        transition.adaptive = false;
        ctx.change(`${path}.ramp.from.${control}`, start, 0);
      }
      else if (start !== undefined) ctx.change(`${path}.ramp.from.${control}`, start, undefined);
    }
    const targets = [];
    for (const {type, operator, value, path: exitPath} of ctx.sensorExits(step, path)) {
      const nativeOperator = operator.startsWith("gt") ? "gte" : "lte";
      ctx.change(exitPath, `${operator} ${value}`, `${nativeOperator} ${value}`);
      targets.push({type, operator: nativeOperator, value});
    }
    const waterLimit = Math.min(step.until?.volume ?? Infinity, lastIndex === 0 ? recipe.volume ?? Infinity : Infinity);
    if (Number.isFinite(waterLimit)) targets.push({type: "pumped", operator: "gte", value: waterLimit});

    let weight = step.target?.weight;
    let ratio = step.target?.brewRatio;
    if (index === lastIndex && recipe.finalWeight !== undefined && weight !== recipe.finalWeight) {
      if (weight !== undefined || ratio !== undefined) {
        ctx.change("finalWeight", recipe.finalWeight, undefined);
      } else {
        weight = recipe.finalWeight;
        ctx.change(`${path}.target.weight`, undefined, weight);
      }
    }
    if (index === lastIndex && recipe.brewRatio !== undefined && ratio !== recipe.brewRatio) {
      if (weight === undefined && ratio === undefined) {
        ratio = recipe.brewRatio;
        ctx.change(`${path}.target.brewRatio`, undefined, ratio);
      } else {
        ctx.change("brewRatio", recipe.brewRatio, undefined);
      }
    }
    if (weight === 0) ctx.fail(`${path}.target.weight`);
    if (weight !== undefined) targets.push({type: "volumetric", operator: "gte", value: weight});
    if (ratio === 0) ctx.fail(`${path}.target.brewRatio`);
    if (ratio !== undefined) targets.push({type: "ratio", operator: "gte", value: ratio});

    return {
      name, phase, valve: 1,
      duration: ctx.number(step.duration, `${path}.duration`, {min: 0.5, max: 300}),
      temperature: step.target?.temperature === undefined ? 0
        : temperatureFor(step.target.temperature, `${path}.target.temperature`, ctx),
      transition, pump, targets,
    };
  });
  return {label, type: "pro", description: recipe.notes ?? "", temperature, ...(dose === undefined ? {} : {dose}), phases};
}
