import validate from "./brew-profile-0.7.validator.mjs";
import validateLegacy from "./brew-profile-0.6.validator.mjs";
import { readGaggiuino, writeGaggiuino, readGaggiMate, writeGaggiMate } from "./profile-converter-gaggi.mjs";
import { readDecent, writeDecent } from "./profile-converter-decent.mjs";

export const profileSizeLimit = 2 * 1024 * 1024;
const sourceKey = "ru.beanzen.profile-converter";
const schemaVersion = "0.7";
const profileDepthLimit = 32;
const legacyExits = {
  pressureAbove: ["pressure", "gt"], pressureBelow: ["pressure", "lt"],
  flowAbove: ["flow", "gt"], flowBelow: ["flow", "lt"],
};
const adapters = new Map([
  ["gaggiuino", { read: readGaggiuino, write: writeGaggiuino }],
  ["gaggimate", { read: readGaggiMate, write: writeGaggiMate }],
  ["decent", { read: readDecent, write: writeDecent }],
]);

export class ConverterError extends Error {
  constructor(code, path = "", detail = "") {
    super(code);
    this.code = code;
    this.path = path;
    this.detail = detail;
  }
}

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function context(changes) {
  return {
    change(path, from, to) {
      if (!equalJSON(from, to)) changes.push({ path, from, to });
    },
    *sensorExits(step, path) {
      for (const type of ["pressure", "flow"]) {
        for (const operator of ["gt", "gte", "lt", "lte"]) {
          const value = step.until?.[type]?.[operator];
          if (value !== undefined) yield {type, operator, value, path: `${path}.until.${type}.${operator}`};
        }
      }
    },
    fail(path) { throw new ConverterError("unsupported", path); },
    record(value, path) {
      if (!isRecord(value)) throw new ConverterError("invalid", path);
      return value;
    },
    list(value, path) {
      if (!Array.isArray(value) || !value.length) throw new ConverterError("invalid", path);
      return value;
    },
    number(value, path, { fallback, min = 0, max = Infinity, strings = false } = {}) {
      if (value === undefined && fallback !== undefined) return fallback;
      const decimal = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
      if (strings && typeof value === "string" && decimal.test(value.trim())) value = Number(value);
      if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) {
        throw new ConverterError("invalid", path);
      }
      return value;
    },
    text(value, path, fallback = "") {
      if (value === undefined) return fallback;
      if (typeof value !== "string") throw new ConverterError("invalid", path);
      return value;
    },
  };
}

function length(value) {
  return new TextEncoder().encode(value).length;
}

function parse(input) {
  if (input.length > profileSizeLimit || length(input) > profileSizeLimit) throw new ConverterError("size");
  if (!input.trim()) throw new ConverterError("empty");
  let doc;
  try {
    const depths = new WeakMap();
    doc = JSON.parse(input.replace(/^\uFEFF/, ""), (_key, value) => {
      // JSON.parse can coerce a JSON number such as 1e999 to Infinity.
      if (typeof value === "number" && !Number.isFinite(value)) throw new ConverterError("invalid");
      if (value !== null && typeof value === "object") {
        let depth = 1;
        for (const child of Object.values(value)) {
          if (child !== null && typeof child === "object") depth = Math.max(depth, 1 + depths.get(child));
        }
        if (depth > profileDepthLimit) throw new ConverterError("size");
        depths.set(value, depth);
      }
      return value;
    });
  } catch (error) {
    if (error instanceof ConverterError) throw error;
    throw new ConverterError(error instanceof RangeError ? "size" : "json");
  }
  if (!isRecord(doc)) throw new ConverterError("invalid", "/");
  return doc;
}

function assertSchema(doc, validator = validate) {
  if (!validator(doc)) {
    const first = validator.errors?.[0];
    throw new ConverterError("schema", first?.instanceLocation || "/", first?.keywordLocation || "");
  }
}

function readBeanzen(input) {
  if (input.schemaVersion !== "0.6") {
    assertSchema(input);
    return input;
  }
  assertSchema(input, validateLegacy);
  for (const recipe of input.recipes ?? []) {
    for (const step of recipe.steps) {
      for (const [field, [type, operator]] of Object.entries(legacyExits)) {
        if (step.until?.[field] === undefined) continue;
        (step.until[type] ??= {})[operator] = step.until[field];
        delete step.until[field];
      }
    }
  }
  return input;
}

function uuidV7() {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  let timestamp = Date.now();
  for (let index = 5; index >= 0; index--) {
    bytes[index] = timestamp % 256;
    timestamp = Math.floor(timestamp / 256);
  }
  bytes[6] = 0x70 | (bytes[6] & 0x0f);
  bytes[8] = 0x80 | (bytes[8] & 0x3f);
  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

function equalJSON(a, b) {
  if (a === b) return true;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((value, index) => equalJSON(value, b[index]));
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a).filter(key => a[key] !== undefined);
    return keys.length === Object.values(b).filter(value => value !== undefined).length
      && keys.every(key => Object.hasOwn(b, key) && equalJSON(a[key], b[key]));
  }
  return false;
}

function readRecipe(profile, format, changes) {
  const ctx = context(changes);
  const recipe = { method: "espresso", ...adapters.get(format).read(ctx.record(profile, "/"), ctx) };
  for (const [field, max] of [["name", 200], ["notes", 4000]]) {
    if (typeof recipe[field] !== "string") continue;
    const value = Array.from(recipe[field]).slice(0, max).join("");
    ctx.change(field, recipe[field], value);
    recipe[field] = value;
  }
  return recipe;
}

function documentNotes(document, recipe, ctx) {
  for (const field of ["coffee", "brews"]) {
    if (document[field]) ctx.change(field, document[field].length, undefined);
  }
  for (const key of Object.keys(document.extensions ?? {})) {
    ctx.change("extensions", key, undefined);
  }
  for (const field of ["brewer", "grinder", "water", "recommendedFor"]) {
    if (recipe[field]) ctx.change(`recipes[0].${field}`, field, undefined);
  }
}

function closeInSeconds(left, right) {
  return Math.abs(left - right) <= 1e-8;
}

function chooseScalar(value, path, ctx) {
  if (!Array.isArray(value)) return value;
  const [low, high] = value;
  if (low > high) throw new ConverterError("invalid", path);
  const center = low + (high - low) / 2;
  if (low !== high) ctx.change(path, value, center);
  return center;
}

function prepareRecipe(recipe, format, ctx) {
  if (recipe.method && recipe.method !== "espresso") throw new ConverterError("method", "recipes[0].method");
  const machineSteps = [];
  for (const [index, step] of recipe.steps.entries()) {
    const path = `steps[${index}]`;
    if (step.time === undefined && machineSteps.length === 0) {
      ctx.change(`${path}.action`, step.action, undefined);
      continue;
    }
    const { pressure, flow } = step.target ?? {};
    if (pressure !== undefined && flow !== undefined) ctx.fail(`${path}.target`);
    const pause = step.action === "pause" || step.action === "wait";
    if (pressure === undefined && flow === undefined && !pause) ctx.fail(`${path}.target`);
    if (step.target?.temperatureMode) ctx.fail(`${path}.target.temperatureMode`);
    if (step.target?.brewRatio !== undefined && format !== "gaggimate") {
      const ratioPath = `${path}.target.brewRatio`;
      if (recipe.dose === undefined) ctx.change(ratioPath, step.target.brewRatio, undefined);
      else step.target.weight = ctx.number(recipe.dose * step.target.brewRatio, ratioPath);
      delete step.target.brewRatio;
    }
    for (const field of ["weight", "temperature", "pressure", "flow", "tds"]) {
      if (Object.hasOwn(step, field)) ctx.change(`${path}.${field}`, step[field], undefined);
    }
    machineSteps.push({ step: pause ? {...step, action: "wait"} : step, path });
  }
  if (!machineSteps.length) ctx.fail("steps");

  let latestStart = 0;
  let canStartEarlier = false;
  const steps = machineSteps.map(({step, path}, index) => {
    const start = step.time ?? latestStart;
    if (step.time !== undefined && (latestStart === undefined || !closeInSeconds(start, latestStart))) {
      ctx.fail(`${path}.time`);
    }
    if (step.time !== undefined && canStartEarlier) ctx.change(`${path}.time`, step.time, undefined);
    const nextStart = machineSteps[index + 1]?.step.time;
    let duration = step.duration;
    if (nextStart !== undefined) {
      if (start === undefined) ctx.fail(`${path}.time`);
      const interval = nextStart - start;
      if (interval <= 0 || (duration !== undefined && !closeInSeconds(interval, duration))) {
        ctx.fail(`${path}.time`);
      }
      duration ??= interval;
    }
    const hasExit = step.until || step.target?.weight !== undefined || step.target?.brewRatio !== undefined;
    const nativeUntimed = format === "gaggiuino" && (hasExit || recipe.volume !== undefined);
    if (duration === undefined && !nativeUntimed) {
      if (index !== machineSteps.length - 1 || start === undefined || canStartEarlier) ctx.fail(`${path}.duration`);
      const total = chooseScalar(recipe.brewTime, "brewTime", ctx);
      if (!(total > start)) ctx.fail(`${path}.duration`);
      duration = total - start;
      ctx.change(`${path}.duration`, undefined, duration);
    }
    if (step.ramp && step.ramp.duration > duration && !closeInSeconds(step.ramp.duration, duration)) {
      ctx.fail(`${path}.ramp.duration`);
    }
    latestStart = start === undefined || duration === undefined ? undefined : start + duration;
    canStartEarlier ||= Boolean(hasExit);
    return { ...step, duration };
  });
  if (recipe.brewTime !== undefined) ctx.change("brewTime", recipe.brewTime, undefined);
  const prepared = { ...recipe, brewTemperature: chooseScalar(recipe.brewTemperature, "brewTemperature", ctx), steps };
  if (recipe.brewRatio !== undefined && format !== "gaggiuino") {
    if (prepared.finalWeight === undefined && recipe.dose !== undefined) {
      prepared.finalWeight = ctx.number(recipe.dose * recipe.brewRatio, "brewRatio", {min: Number.MIN_VALUE});
      ctx.change("finalWeight", undefined, prepared.finalWeight);
    }
    ctx.change("brewRatio", recipe.brewRatio, undefined);
  }
  return prepared;
}

function fromMachine(input, format, changes) {
  const recipe = readRecipe(input, format, changes);
  const doc = {
    schemaVersion,
    recipes: [{ id: uuidV7(), ...recipe, extensions: { [sourceKey]: { format, profile: input } } }],
  };
  assertSchema(doc);
  return doc;
}

function toMachine(input, format, ctx, changes) {
  input = readBeanzen(input);
  if (input.recipes?.length !== 1) throw new ConverterError("recipes");
  const { id, extensions, ...recipe } = input.recipes[0];
  const source = extensions?.[sourceKey];
  documentNotes(input, recipe, ctx);
  for (const key of Object.keys(extensions ?? {})) {
    if (key !== sourceKey) ctx.change("recipes[0].extensions", key, undefined);
  }
  if (isRecord(source) && adapters.has(source.format)) {
    const nativeChanges = [];
    let initial;
    try {
      initial = readRecipe(source.profile, source.format, nativeChanges);
    } catch (error) {
      if (!(error instanceof ConverterError)) throw error;
    }
    if (source.format === format && equalJSON(initial, recipe)) {
      return { profile: source.profile, changes, restored: true };
    }
    if (initial) changes.push(...nativeChanges);
    ctx.change(`recipes[0].extensions[${sourceKey}]`, source.format, undefined);
  } else if (source !== undefined) {
    ctx.change("recipes[0].extensions", sourceKey, undefined);
  }
  const author = recipe.author ?? input.author;
  if (input.author && recipe.author) ctx.change("author", input.author.name || "author", undefined);
  const profile = adapters.get(format).write(prepareRecipe({...recipe, author}, format, ctx), ctx);
  return { profile, changes, restored: false };
}

export function convertProfile(input, from, to) {
  const importing = to === "beanzen" && adapters.has(from);
  if (!importing && !(from === "beanzen" && adapters.has(to))) throw new ConverterError("route");
  const source = parse(input);
  const changes = [];
  const result = importing
    ? { profile: fromMachine(source, from, changes), changes, restored: false }
    : toMachine(source, to, context(changes), changes);
  if (length(JSON.stringify(result.profile, null, 2)) > profileSizeLimit) throw new ConverterError("size");
  return result;
}
