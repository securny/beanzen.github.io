import validate05 from "./brew-profile-0.5.validator.mjs";
import validate06 from "./brew-profile-0.6.validator.mjs";
import validate07 from "./brew-profile-0.7.validator.mjs";
import validate08 from "./brew-profile-0.8.validator.mjs";
import { formatTime, showRecipeCharts } from "./profile-charts.mjs";

const UUID_V7 = /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const HTML_LIMIT = 256 * 1024;
const MAX_BREW_SECONDS = 86400; // RecipeChartProjector accepts recipes up to 24 hours.
const MAX_FLOAT = 3.402823466e38;
const MAX_COMPOUNDS = 20;

export function createID() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  let time = Date.now();
  for (let i = 5; i >= 0; i--) {
    bytes[i] = time % 256;
    time = Math.floor(time / 256);
  }
  bytes[6] = (bytes[6] & 15) | 112;
  bytes[8] = (bytes[8] & 63) | 128;
  const hex = Array.from(bytes, n => n.toString(16).padStart(2, "0")).join("");
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join("-");
}

class ProfileError extends Error {
  constructor(key, field) {
    super(key);
    this.field = field;
  }
}

function need(condition, key, row, name) {
  if (!condition) throw new ProfileError(key, row.fields[name]);
}

function compact(values) {
  return Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined && value !== ""));
}

function nested(values) {
  const result = compact(values);
  return Object.keys(result).length ? result : undefined;
}

function secureURL(value, row, name) {
  if (!value) return undefined;
  const url = URL.canParse(value) ? new URL(value) : null;
  need(url?.protocol === "https:" && !url.username && !url.password, "https", row, name);
  return url.href;
}

function uuid(value, row) {
  need(UUID_V7.test(value), "invalidID", row, "id");
  return value.toLowerCase();
}

function range(lower, upper, row, field) {
  if (upper === undefined) return lower;
  need(lower !== undefined && upper >= lower, "maxValue", row, field);
  return upper === lower ? lower : [lower, upper];
}

function originProfile(row) {
  const { country, variety, ...origin } = row.values;
  const bean = compact({
    ...origin,
    country,
    variety: variety.length ? variety : undefined
  });
  need(Object.keys(bean).length, "missingOrigin", row, "country");
  return bean;
}

function recipePlan(row) {
  const v = row.values;
  let previousEnd = 0;
  let previousWeight = 0;
  need(row.steps.length, "firstStep", row, "brewTime");
  const steps = row.steps.map((step, index) => {
    const { time, duration, action, comment, targetWeight, targetTemperature, targetFlow, targetPressure } = step.values;
    const target = nested({ weight: targetWeight, temperature: targetTemperature, flow: targetFlow, pressure: targetPressure });
    need(action || target, "stepContent", step, "action");
    need(index !== 0 || time === 0, "firstStep", step, "time");
    const secondsTolerance = 1e-9;
    need(time + secondsTolerance >= previousEnd, "stepOrder", step, "time");
    const start = Math.max(time, previousEnd);
    // Match the app's strict interval ordering while allowing decimal rounding at a boundary.
    let length = duration;
    const end = start + (length ?? 0);
    need(end <= v.brewTime + secondsTolerance && start <= v.brewTime, "stepEnd", step, "time");
    if (length !== undefined && end > v.brewTime) length = v.brewTime - start;
    previousEnd = start + (length ?? 0);
    if (targetWeight !== undefined) {
      need(length > 0 && previousEnd > start, "weightDuration", step, "duration");
      need(targetWeight >= previousWeight, "descendingWeight", step, "targetWeight");
      need(Number.isFinite(Math.fround((targetWeight - previousWeight) / length)), "weightFlow", step, "targetWeight");
      previousWeight = targetWeight;
    }
    return compact({ time: start, duration: length > 0 ? length : undefined, action, target, comment });
  });
  need(previousWeight === v.finalWeight, "finalWeight", row, "finalWeight");
  return { finalWeight: v.finalWeight, brewTime: range(v.brewTime, v.timeMax, row, "timeMax"), steps };
}

function waterComposition(rows = []) {
  if (!rows.length) return undefined;
  need(rows.length <= MAX_COMPOUNDS, "compoundLimit", rows[MAX_COMPOUNDS], "compound");
  return rows.map(row => {
    const compound = row.values.compound.trim();
    const { amount, unit } = row.values;
    need(compound, "requiredField", row, "compound");
    need([...compound].length <= 20, "compoundLength", row, "compound");
    const text = String(amount ?? "").trim().replace(",", ".");
    need(/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(text) && Number.isFinite(Number(text)), "compoundAmount", row, "amount");
    need(unit === "mgPerL" || unit === "ppmCaCO3", "requiredField", row, "unit");
    return { compound, amount: Number(text), unit };
  });
}

function recipeProfile(row) {
  const v = row.values;
  need(v.recipeName, "requiredField", row, "recipeName");
  const preparation = (row.preparation ?? []).map(step => {
    const { action, comment } = step.values;
    need(action?.trim(), "requiredField", step, "action");
    need(action !== "pause", "preparationPause", step, "action");
    return compact({ action, comment });
  });
  const plan = recipePlan(row);
  return compact({
    id: uuid(v.id, row), name: v.recipeName, method: v.method,
    dose: v.dose, ...plan, steps: [...preparation, ...plan.steps],
    brewTemperature: range(v.brewTemperature, v.temperatureMax, row, "temperatureMax"),
    notes: v.notes,
    brewer: nested({ type: v.brewerType, brand: v.brewerBrand, model: v.brewerModel }),
    grinder: nested({ brand: v.grinderBrand, model: v.grinderModel, grindSetting: v.grindSetting, info: v.grindInfo }),
    water: nested({ name: v.waterName, tds: v.waterTDS, composition: waterComposition(row.composition), notes: v.waterNotes }),
    author: nested({ name: v.authorName, url: secureURL(v.authorURL, row, "authorURL") })
  });
}

function coffeeProfile(coffeeRow, origins) {
  const v = coffeeRow.values;
  need(v.name, "requiredField", coffeeRow, "name");
  need(v.roaster, "requiredField", coffeeRow, "roaster");
  need(!(v.scoreSystem || v.description) || v.score !== undefined, "missingScore", coffeeRow, "score");
  need(v.score === undefined || v.scoreSystem, "missingScoreSystem", coffeeRow, "scoreSystem");
  const id = uuid(v.id, coffeeRow);
  const photo = secureURL(v.photo, coffeeRow, "photo");
  return compact({
    id, name: v.name, roaster: v.roaster, code: v.code,
    url: secureURL(v.url, coffeeRow, "url"), roast: v.roast,
    photos: photo ? [{ uri: photo }] : undefined,
    scores: v.score === undefined ? undefined : [compact({ system: v.scoreSystem, score: v.score, description: v.description })],
    beans: origins.map(originProfile)
  });
}

export function buildProfile(coffeeRow, origins, recipeRows) {
  const rows = Array.isArray(coffeeRow) ? coffeeRow : coffeeRow ? [{ ...coffeeRow, origins }] : [];
  if (!rows.length && !recipeRows.length) throw new ProfileError("missingRecipe");
  const ids = new Set();
  function unique(item, row) {
    need(!ids.has(item.id), "duplicateID", row, "id");
    ids.add(item.id);
    return item;
  }
  const coffees = rows.map(row => unique(coffeeProfile(row, row.origins), row));
  const recipes = recipeRows.map(row => unique(recipeProfile(row), row));
  for (const [index, recipe] of recipes.entries()) {
    const row = recipeRows[index];
    const coffeeIds = [];
    coffees.forEach((coffee, i) => {
      const direction = row.links?.[i] ?? (i === 0 ? "recipe" : "");
      if (direction === "recipe" || direction === "both") (coffee.recipeIds ??= []).push(recipe.id);
      if (direction === "coffee" || direction === "both") coffeeIds.push(coffee.id);
    });
    const filters = row.filters ?? [];
    if (coffeeIds.length || filters.length) {
      recipe.recommendedFor = compact({ coffeeIds: coffeeIds.length ? coffeeIds : undefined,
        filters: filters.length ? filters : undefined });
    }
  }
  const mixed = coffees.length > 1 || (coffees.length && (coffees[0].recipeIds?.length ?? 0) !== recipes.length);
  const doc = compact({ schemaVersion: "0.8", coffee: coffees.length ? coffees : undefined,
    recipes: recipes.length ? recipes : undefined });
  // Old readers require every recipe to be linked from the single coffee.
  if (!mixed && !recipes.some(({ recommendedFor: rec }) => rec?.coffeeIds || rec?.filters?.length > 1)) {
    const legacyRecipes = recipes.map(recipe => recipe.recommendedFor
      ? { ...recipe, recommendedFor: recipe.recommendedFor.filters[0] } : recipe);
    for (const [schemaVersion, validate] of [["0.5", validate05], ["0.6", validate06], ["0.7", validate07]]) {
      const candidate = { ...doc, schemaVersion };
      if (legacyRecipes.length) candidate.recipes = legacyRecipes;
      if (validate(candidate)) return candidate;
    }
  }
  if (!validate08(doc)) throw new ProfileError("invalidProfile", rows[0]?.fields?.id ?? recipeRows[0]?.fields?.id);
  return doc;
}

export function htmlBlock(profile) {
  const json = JSON.stringify(profile, null, 2).replaceAll("<", "\\u003c");
  const html = '<script id="beanzen-brew-profile" type="application/json">\n' + json + "\n</script>";
  if (new TextEncoder().encode(html).length >= HTML_LIMIT) throw new ProfileError("sizeLimit");
  return html;
}

function element(tag, attrs = {}, label = "") {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  if (label) node.textContent = label;
  return node;
}

function mount(root, copy, catalogs) {
  const form = root.querySelector("form");
  const snippet = root.querySelector("#profile-snippet");
  const status = root.querySelector("[data-status]");
  const error = root.querySelector("[data-error]");
  const generate = form.querySelector('button[type="submit"]');
  const copyButton = root.querySelector("[data-copy]");
  const glyphs = document.querySelector("#profile-glyphs").content;
  const numbers = new Intl.NumberFormat(document.documentElement.lang, { maximumFractionDigits: 3 });
  const plurals = new Intl.PluralRules(document.documentElement.lang);
  const collator = new Intl.Collator(document.documentElement.lang);
  const lots = [];
  const recipes = [];
  let invalidField;
  let fieldID = 0;

  function glyph(name) {
    return glyphs.querySelector('[data-glyph="' + name + '"] > svg')?.cloneNode(true);
  }

  function setRequired(control, required) {
    control.required = Boolean(required);
    control.labels[0]?.querySelector(".profileRequired")?.toggleAttribute("hidden", !required);
  }

  function field(container, name, options = {}) {
    const { type = "text", choices, sorted, required, min, max, length, value, icon, title, noLabel } = options;
    const wrapper = element("div", { class: "profileField" });
    const id = "profile-field-" + ++fieldID;
    const label = element("label", { for: id });
    if (icon) label.append(glyph(icon));
    label.append(document.createTextNode(title ?? copy.fields[name]));
    if (name !== "id") label.append(element("span", { class: "profileRequired", "aria-hidden": "true", hidden: "" }, "*"));
    if (noLabel) label.classList.add("profileVisuallyHidden");
    const control = element(choices ? "select" : type === "textarea" ? "textarea" : "input", { id, name });
    const example = copy.examples[name];
    if (choices) {
      const exampleLabel = choices[example];
      control.append(element("option", { value: "" }, exampleLabel ? copy.selectExample + exampleLabel : "—"));
      const entries = Object.entries(choices);
      if (sorted) entries.sort((left, right) => collator.compare(left[1], right[1]));
      for (const [token, text] of entries) control.append(element("option", { value: token }, text));
    } else {
      if (type === "textarea") control.rows = noLabel ? 4 : 2;
      else control.type = type;
      if (example) control.placeholder = example;
    }
    if (type === "number") control.step = "any";
    if (min !== undefined) control.min = min;
    if (max !== undefined) control.max = max;
    if (length) control.maxLength = length;
    if (value !== undefined) control.value = value;
    wrapper.append(label, control);
    container.append(wrapper);
    setRequired(control, required);
    return control;
  }

  function fields(container, config) {
    return Object.fromEntries(Object.entries(config).map(([name, options]) => [name, field(container, name, options)]));
  }

  function data(controls) {
    const values = Object.fromEntries(Object.entries(controls).map(([key, input]) =>
      [key, input.type === "number" ? (input.value === "" ? undefined : input.valueAsNumber) : input.value.trim()]
    ));
    return { fields: controls, values };
  }

  function disclosure(parent, title, className, open = false) {
    const region = element("details", { class: className });
    const summary = element("summary", {}, title);
    const body = element("div");
    region.open = open;
    region.append(summary, body);
    parent.append(region);
    return { region, summary, body };
  }

  function rows(parent) {
    const body = element("div", { class: "profileRows" });
    parent.append(body);
    return body;
  }

  function section(parent, title, open = false) {
    return rows(disclosure(parent, title, "profileSection", open).body);
  }

  function more(parent) {
    return rows(disclosure(parent, copy.more, "profileMore").body);
  }

  function withIndex(title, index) {
    return title + " " + (index + 1);
  }

  const optionalText = { length: 200 };
  const positive = { type: "number", min: 0.000001 };
  const seconds = { ...positive, max: MAX_BREW_SECONDS };
  const weight = { ...positive, max: MAX_FLOAT };
  const temperature = { type: "number", min: 0, max: 100 };
  const notes = { type: "textarea", length: 4000 };
  const link = { type: "url", length: 2000, icon: "website" };
  const identity = { required: true, length: 36 };
  function hintAfter(control, text) {
    control.parentElement.after(element("p", { class: "profileHint profileRowHint" }, text));
  }

  function removeButton(target, text, action) {
    const button = element("button", { type: "button", class: "profileTextButton profileRemove" }, text);
    button.addEventListener("click", action);
    target.append(button);
    return button;
  }

  const firstLot = form.querySelector(".profileCoffee");
  const emptyLot = firstLot.cloneNode(true);
  const addCoffee = form.querySelector("[data-add-coffee]");

  function mountLot(box) {
    const origins = [];
    const coffeeArea = box.querySelector("[data-coffee]");
    const scoresArea = box.querySelector("[data-scores]");
    const coffeeHeading = box.querySelector("[data-coffee-heading]");
    const coffeeSubtitle = box.querySelector("[data-coffee-subtitle]");
    const photo = field(box.querySelector("[data-coffee-photo]"), "photo", { ...link, icon: "photo" });

    const coffee = {
      ...fields(coffeeArea, {
        roaster: { required: true, length: 200, icon: "roaster" },
        name: { required: true, length: 200, icon: "tag", type: "textarea" },
        roast: { choices: catalogs.roast, icon: "temperature" }
      }),
      ...fields(more(coffeeArea), { code: { ...optionalText, icon: "tag" }, url: link, id: { ...identity, value: createID() } }),
      ...fields(scoresArea, {
        scoreSystem: { choices: catalogs.scoreSystem, icon: "tag" },
        score: { type: "number", min: 0, max: 999, icon: "score" },
        description: { type: "textarea", length: 2000 }
      }),
      photo
    };

    hintAfter(coffee.id, copy.identityHint);
    coffee.name.rows = 1;

    function refreshCoffee() {
      const { name, roast, roaster, description, score, scoreSystem } = data(coffee).values;
      const roastName = catalogs.roast[roast] ?? "";
      const roastLabel = roastName && !roastName.toLocaleLowerCase().endsWith(copy.roastSuffix)
        ? roastName + " " + copy.roastSuffix : roastName;
      const header = [roaster, roastLabel].filter(Boolean).join(" · ");
      coffeeHeading.textContent = header || name || copy.newCoffee;
      coffeeSubtitle.textContent = header ? name : "";
      coffeeSubtitle.hidden = !coffeeSubtitle.textContent;
      setRequired(coffee.scoreSystem, score !== undefined || description !== "");
      setRequired(coffee.score, scoreSystem !== "" || description !== "");
      coffee.score.max = scoreSystem === "sca-q" ? 100 : 999;
    }

    const addOrigin = box.querySelector("[data-add-origin]");
    function refreshOrigins() {
      origins.forEach((origin, i) => {
        origin.summary.textContent = origins.length === 1 ? copy.origin : withIndex(copy.origin, i);
      });
    }

    addOrigin.addEventListener("click", () => {
      const origin = disclosure(box.querySelector("[data-origins]"), copy.origin, "profileSection", true);
      const primary = rows(origin.body);
      origin.fields = {
        ...fields(primary, {
          country: { choices: catalogs.country, sorted: true, icon: "country" },
          processing: { choices: catalogs.processing, sorted: true },
          variety: { choices: catalogs.variety, sorted: true, icon: "bean" }
        }),
        ...fields(more(primary), {
          region: optionalText, farm: optionalText, producer: optionalText, percentage: { ...positive, max: 100 }
        })
      };
      origin.varieties = varietySelection(origin.fields.variety);
      origins.push(origin);
      removeButton(primary, copy.removeOrigin, () => {
        origins.splice(origins.indexOf(origin), 1);
        origin.region.remove();
        refreshOrigins();
        addOrigin.focus();
        invalidate();
      });
      refreshOrigins();
      origin.fields.country.focus();
      invalidate();
    });

    const lot = { box, coffee, origins, refreshCoffee };
    if (lots.length) removeButton(box, copy.removeCoffee, () => {
      lots.splice(lots.indexOf(lot), 1);
      box.remove();
      refreshLinks();
      invalidate();
      addCoffee.focus();
    });
    lots.push(lot);
    refreshCoffee();
    return lot;
  }

  mountLot(firstLot);
  addCoffee.addEventListener("click", () => {
    const box = emptyLot.cloneNode(true);
    addCoffee.before(box);
    mountLot(box).coffee.roaster.focus();
    refreshLinks();
    invalidate();
  });

  function refreshLinks() {
    for (const recipe of recipes) {
      const previous = recipe.links;
      recipe.links = new Map();
      recipe.linkArea.replaceChildren();
      recipe.linkArea.hidden = firstLot.disabled;
      lots.forEach((lot, i) => {
        const title = [lot.coffee.name.value.trim(), lot.coffee.roaster.value.trim()].filter(Boolean).join(" · ");
        const control = field(recipe.linkArea, "relation", { title: title || withIndex(copy.coffee, i),
          choices: { recipe: copy.coffeeToRecipe, coffee: copy.recipeToCoffee, both: copy.bothWays } });
        control.options[0].textContent = copy.independent;
        control.value = previous.get(lot)?.value ?? (i === 0 ? "recipe" : "");
        control.disabled = firstLot.disabled;
        recipe.links.set(lot, control);
      });
    }
  }

  function recommendations(recipe) {
    const region = section(recipe.body, copy.recommended, true);
    recipe.links = new Map();
    recipe.linkArea = element("div");
    region.append(recipe.linkArea);
    recipe.filters = [];
    const add = element("button", { type: "button", class: "profileTextButton" }, copy.addFilter);
    region.append(add);
    add.addEventListener("click", () => {
      const container = element("div");
      add.before(container);
      const inputs = fields(container, {
        roaster: optionalText, roast: { choices: catalogs.roast }, country: { choices: catalogs.country, sorted: true },
        processing: { choices: catalogs.processing, sorted: true }, variety: { choices: catalogs.variety, sorted: true },
        region: optionalText, farm: optionalText, producer: optionalText,
        elevationMin: { type: "number", min: 0, title: copy.elevationMin },
        elevationMax: { type: "number", min: 0, title: copy.elevationMax }
      });
      const selections = new Map();
      for (const key of ["roast", "country", "processing", "variety"]) {
        selections.set(key, varietySelection(inputs[key], copy.addValue, copy.removeValue));
      }
      const item = { inputs, selections };
      recipe.filters.push(item);
      removeButton(container, copy.removeFilter, () => {
        recipe.filters.splice(recipe.filters.indexOf(item), 1);
        container.remove();
        add.focus();
        invalidate();
      });
      inputs.roaster.focus();
      invalidate();
    });
  }

  function readFilter({ inputs, selections }) {
    const row = data(inputs), v = row.values;
    const values = key => {
      const list = selections.has(key) ? [...selections.get(key)] : [v[key]].filter(Boolean);
      return list.length ? list : undefined;
    };
    const lower = v.elevationMin ?? v.elevationMax, upper = v.elevationMax ?? lower;
    need(lower === undefined || upper >= lower, "filterRange", row, "elevationMax");
    const filter = compact({
      coffee: nested({ roaster: values("roaster"), roast: values("roast") }),
      bean: nested({ country: values("country"), processing: values("processing"), variety: values("variety"),
        region: values("region"), farm: values("farm"), producer: values("producer"),
        elevation: lower === undefined ? undefined : [lower, upper] })
    });
    need(Object.keys(filter).length, "emptyFilter", row, "roaster");
    return filter;
  }

  function varietySelection(select, addLabel = copy.addVariety, removeLabel = copy.removeVariety) {
    const values = new Set();
    const chips = element("ul", { class: "profileSelection", hidden: "" });
    const empty = select.options[0];
    const example = empty.textContent;
    select.after(chips);

    select.addEventListener("change", () => {
      const code = select.value;
      if (!code || values.has(code)) return;
      const option = select.selectedOptions[0];
      const label = option.textContent;
      values.add(code);
      select.value = "";
      option.disabled = true;
      chips.hidden = false;
      empty.textContent = addLabel;

      const item = element("li");
      const button = element("button", {
        type: "button", "aria-label": removeLabel + " " + label
      }, label + " ×");
      button.addEventListener("click", () => {
        values.delete(code);
        option.disabled = false;
        item.remove();
        if (!values.size) {
          chips.hidden = true;
          empty.textContent = example;
        }
        invalidate();
        select.focus();
      });
      item.append(button);
      chips.append(item);
      invalidate();
    });

    return values;
  }

  function readOrigin(origin) {
    const row = data(origin.fields);
    row.values.variety = [...origin.varieties];
    return row;
  }

  function readRecipe(recipe, exporting = false) {
    return {
      ...data(recipe.fields),
      links: [...recipe.links.values()].map(input => input.value),
      filters: exporting ? recipe.filters.map(readFilter) : [],
      composition: recipe.composition.map(item => data(item.fields)),
      preparation: recipe.preparation.map(step => data(step.fields)),
      steps: recipe.steps.map(step => data(step.fields))
    };
  }

  function rangeText(lower, upper, format) {
    if (lower === undefined) return "—";
    return upper !== undefined && lower < upper ? format(lower) + "–" + format(upper) : format(lower);
  }

  function refreshRecipe(recipe, index, chartsChanged = true) {
    const draft = readRecipe(recipe);
    const v = draft.values;
    recipe.heading.textContent = v.recipeName || withIndex(copy.recipe, index);
    const brewer = [v.brewerBrand, v.brewerModel].filter(Boolean).join(" ") || v.brewerType || copy.methods[v.method];
    const count = recipe.preparation.length + recipe.steps.length;
    const countLabel = copy.stepCounts[plurals.select(count)] ?? copy.stepCounts.other;
    const commonTemperature = !draft.steps.some(step => step.values.targetTemperature !== undefined);
    const temperature = commonTemperature && v.brewTemperature !== undefined
      ? rangeText(v.brewTemperature, v.temperatureMax, numbers.format) + " °C" : "";
    recipe.subtitle.textContent = [brewer, count + " " + countLabel, temperature].filter(Boolean).join(" · ");
    recipe.ratio.textContent = v.dose > 0 && v.finalWeight > 0 ? "1:" + numbers.format(Math.round(v.finalWeight / v.dose * 10) / 10) : "—";
    recipe.time.textContent = rangeText(v.brewTime, v.timeMax, formatTime);
    recipe.finishTime.textContent = recipe.time.textContent;
    recipe.composition.forEach((item, i) => {
      const { compound, amount, unit } = draft.composition[i].values;
      item.clock.textContent = (i + 1) + ".";
      item.title.textContent = [compound || copy.fields.compound, amount, copy.waterUnits[unit]].filter(Boolean).join(" ");
    });
    recipe.preparation.forEach((step, i) => {
      step.clock.textContent = (i + 1) + ".";
      step.title.textContent = draft.preparation[i].values.action || copy.preparation;
      step.up.hidden = i === 0;
      step.down.hidden = i === recipe.preparation.length - 1;
    });
    let previous = 0;
    for (const [index, step] of draft.steps.entries()) {
      const { time, targetWeight, action, targetTemperature, targetFlow, targetPressure } = step.values;
      const entry = recipe.steps[index];
      entry.clock.textContent = formatTime(time);
      let caption = copy.actions[action] || "";
      if (targetWeight !== undefined) {
        const delta = targetWeight - previous;
        caption = [caption, (delta >= 0 ? "+" : "−") + numbers.format(Math.abs(delta)) + " " + copy.weightUnit, "→", numbers.format(targetWeight) + " " + copy.weightUnit].filter(Boolean).join(" ");
        previous = targetWeight;
      }
      entry.title.textContent = caption || withIndex(copy.step, index);
      setRequired(step.fields.duration, targetWeight !== undefined);
      entry.hint.hidden = Boolean(action || [targetWeight, targetTemperature, targetFlow, targetPressure].some(value => value !== undefined));
      entry.remove.hidden = recipe.steps.length === 1;
    }
    if (!chartsChanged) return;
    let plan;
    try {
      plan = recipePlan(draft);
    } catch (failure) {
      if (!(failure instanceof ProfileError)) throw failure;
    }
    showRecipeCharts(recipe.charts, plan, copy);
  }

  function metricOutput(parent, title) {
    const metric = element("div", { class: "profileMetric" });
    const output = element("span", { class: "profileMetricNumber" }, "—");
    metric.append(element("span", { class: "profileMetricLabel" }, title), output);
    parent.append(metric);
    return output;
  }

  function stepRow(parent, title, open) {
    const step = disclosure(parent, "", "profileStep", open);
    step.clock = element("span", { class: "profileStepClock" }, "—");
    step.title = element("span", {}, title);
    step.summary.append(step.clock, step.title);
    return step;
  }

  function compositionEditor(recipe, parent) {
    const list = element("div");
    const add = element("button", { type: "button", class: "profileTextButton" }, copy.addCompound);
    parent.append(list, add);
    const items = [];
    recipe.composition = items;
    function update(focus) {
      add.hidden = items.length >= MAX_COMPOUNDS;
      invalidate();
      refreshRecipe(recipe, recipes.indexOf(recipe), false);
      focus.focus();
    }
    add.addEventListener("click", () => {
      if (items.length >= MAX_COMPOUNDS) return;
      const item = stepRow(list, copy.fields.compound, true);
      const editor = rows(item.body);
      item.fields = fields(editor, {
        compound: { required: true, length: 20 },
        amount: { required: true },
        unit: { required: true, choices: copy.waterUnits }
      });
      item.fields.amount.inputMode = "decimal";
      removeButton(editor, copy.removeCompound, () => {
        items.splice(items.indexOf(item), 1);
        item.region.remove();
        update(add);
      });
      items.push(item);
      update(item.fields.compound);
    });
  }

  function preparationSteps(recipe, parent) {
    const list = element("div", { class: "profilePreparation" });
    const add = element("button", { type: "button", class: "profileTextButton" }, copy.addPreparation);
    parent.append(list, add);
    const items = [];
    recipe.preparation = items;

    function update(focus) {
      invalidate();
      refreshRecipe(recipe, recipes.indexOf(recipe), false);
      focus.focus();
    }

    add.addEventListener("click", () => {
      const step = stepRow(list, copy.preparation, true);
      const editable = rows(step.body);
      step.fields = fields(editable, {
        action: { required: true },
        comment: { type: "textarea", length: 500, title: copy.preparationComment }
      });
      step.fields.action.placeholder = copy.preparationExample;
      step.fields.comment.placeholder = copy.preparationNote;
      const controls = element("div");
      editable.append(controls);

      function moveButton(label, offset) {
        const button = element("button", { type: "button", class: "profileTextButton" }, label);
        button.addEventListener("click", () => {
          const index = items.indexOf(step);
          const other = items[index + offset];
          if (!other) return;
          if (offset < 0) other.region.before(step.region);
          else other.region.after(step.region);
          items[index] = other;
          items[index + offset] = step;
          update(step.summary);
        });
        controls.append(button);
        return button;
      }

      step.up = moveButton(copy.moveUp, -1);
      step.down = moveButton(copy.moveDown, 1);
      removeButton(controls, copy.removeStep, () => {
        items.splice(items.indexOf(step), 1);
        step.region.remove();
        update(add);
      });
      items.push(step);
      update(step.fields.action);
    });
  }

  const addRecipe = root.querySelector("[data-add-recipe]");
  function removeRecipe(recipe) {
    recipes.splice(recipes.indexOf(recipe), 1);
    recipe.region.remove();
    recipes.forEach((item, index) => refreshRecipe(item, index, false));
  }

  function appendRecipe() {
    const recipe = disclosure(root.querySelector("[data-recipes]"), "", "profileRecipe", true);
    recipe.heading = element("span", { class: "profileRecipeName" });
    recipe.subtitle = element("span", { class: "profileObjectSubtitle" });
    const header = element("span", { class: "profileRecipeHeader" });
    header.append(recipe.heading, recipe.subtitle);
    recipe.summary.append(glyph("book"), header);

    recipe.charts = element("div", { class: "profileCharts", hidden: "" });
    const metrics = element("div", { class: "profileMetrics" });
    const upper = element("div", { class: "profileMetricUpper" });
    const lower = element("div", { class: "profileMetricLower" });
    metrics.append(upper, lower);
    recipe.body.append(recipe.charts, metrics);
    recipe.fields = fields(upper, {
      dose: { ...weight, max: 1000, title: copy.metricDose },
      finalWeight: { ...weight, required: true, title: copy.metricWeight }
    });
    recipe.ratio = metricOutput(upper, copy.ratio);
    recipe.time = metricOutput(lower, copy.metricTime);
    recipe.fields.brewTemperature = field(lower, "brewTemperature", { ...temperature, title: copy.metricTemperature });
    const extra = disclosure(metrics, copy.extraMetrics, "profileMore");
    recipe.fields.temperatureMax = field(rows(extra.body), "temperatureMax", temperature);

    const steps = section(recipe.body, copy.steps, true);
    preparationSteps(recipe, steps);
    const stepList = element("div", { class: "profileSteps" });
    const addStep = element("button", { type: "button", class: "profileTextButton" }, copy.addStep);
    steps.append(stepList, addStep);
    recipe.steps = [];

    // Finish owns the total time, shares its summary with the metric strip and is not removable.
    const finish = stepRow(steps, copy.finish, true);
    recipe.finishTime = finish.clock;
    Object.assign(recipe.fields, fields(rows(finish.body), {
      brewTime: { ...seconds, required: true, icon: "time" }, timeMax: seconds
    }));

    recipe.fields.recipeName = field(rows(recipe.body), "recipeName", { required: true, length: 200, type: "textarea", icon: "tag" });
    recipe.fields.recipeName.rows = 1;
    Object.assign(recipe.fields, fields(section(recipe.body, copy.brewer), {
      brewerBrand: { ...optionalText, icon: "brewer" }, brewerModel: optionalText, brewerType: optionalText
    }));
    recipe.fields.method = field(rows(recipe.body), "method", { choices: copy.methods, icon: "brewer" });
    Object.assign(recipe.fields, fields(section(recipe.body, copy.grinder), {
      grinderBrand: { ...optionalText, icon: "grinder" }, grinderModel: optionalText, grindSetting: { length: 100 }, grindInfo: notes
    }));
    recommendations(recipe);
    const water = section(recipe.body, copy.water);
    Object.assign(recipe.fields, fields(water, {
      waterName: { ...optionalText, icon: "water" }, waterTDS: { type: "number", min: 0 }
    }));
    compositionEditor(recipe, water);
    recipe.fields.waterNotes = field(water, "waterNotes", notes);
    recipe.fields.notes = field(section(recipe.body, copy.notes), "notes", { ...notes, noLabel: true });
    Object.assign(recipe.fields, fields(section(recipe.body, copy.author), {
      authorName: { ...optionalText, icon: "person" }, authorURL: link
    }));
    recipe.fields.id = field(more(recipe.body), "id", { ...identity, value: createID() });
    hintAfter(recipe.fields.id, copy.identityHint);
    removeButton(recipe.body, copy.removeRecipe, () => {
      removeRecipe(recipe);
      addRecipe.focus();
      invalidate();
    });

    function appendStep() {
      const previous = recipe.steps.at(-1)?.fields;
      const start = previous ? Math.round((Number(previous.time.value) + Number(previous.duration.value)) * 1e6) / 1e6 : 0;
      const step = stepRow(stepList, copy.step, true);
      const editable = rows(step.body);
      step.fields = fields(editable, {
        time: { type: "number", min: 0, max: MAX_BREW_SECONDS, required: true, value: start, icon: "time" },
        targetWeight: { ...weight, min: 0, icon: "weight" }, duration: { ...seconds, icon: "time" }
      });
      const advanced = more(editable);
      Object.assign(step.fields, fields(advanced, {
        action: { choices: copy.actions }, targetTemperature: { ...temperature, icon: "temperature" },
        targetFlow: { type: "number", min: 0 }, targetPressure: { type: "number", min: 0 },
        comment: { type: "textarea", length: 500 }
      }));
      step.hint = element("p", { class: "profileHint profileRowHint" }, copy.stepNeedsValue);
      editable.append(step.hint);
      step.remove = removeButton(editable, copy.removeStep, () => {
        recipe.steps.splice(recipe.steps.indexOf(step), 1);
        step.region.remove();
        refreshRecipe(recipe, recipes.indexOf(recipe));
        addStep.focus();
        invalidate();
      });
      recipe.steps.push(step);
      return step;
    }

    recipes.push(recipe);
    refreshLinks();
    appendStep();
    refreshRecipe(recipe, recipes.length - 1);
    addStep.addEventListener("click", () => {
      const step = appendStep();
      refreshRecipe(recipe, recipes.indexOf(recipe));
      step.fields.time.focus();
      invalidate();
    });
    return recipe;
  }

  addRecipe.addEventListener("click", () => {
    appendRecipe().summary.focus();
    invalidate();
  });

  function invalidate() {
    snippet.value = "";
    copyButton.disabled = true;
    error.hidden = true;
    invalidField?.removeAttribute("aria-invalid");
    invalidField?.removeAttribute("aria-describedby");
    invalidField = undefined;
    status.textContent = "";
  }

  function reveal(control) {
    for (let parent = control.parentElement; parent && parent !== form; parent = parent.parentElement) {
      if (parent.tagName === "DETAILS") parent.open = true;
    }
  }

  // An untouched starter must not block a coffee-only export when switching back.
  function addStarterRecipe() {
    const recipe = appendRecipe();
    recipe.untouched = true;
    recipe.region.addEventListener("input", () => { recipe.untouched = false; }, { once: true });
    recipe.region.addEventListener("click", event => {
      if (event.target.closest("button")) recipe.untouched = false;
    });
  }

  function updateMode() {
    const recipesOnly = form.elements.profileMode.value === "recipes";
    for (const lot of lots) lot.box.disabled = lot.box.hidden = recipesOnly;
    addCoffee.hidden = recipesOnly;
    refreshLinks();
    root.querySelector("[data-instructions]").textContent = recipesOnly ? copy.recipeInstructions : copy.instructions;
    root.querySelector("[data-coffee-example]").hidden = recipesOnly;
    root.querySelector("[data-recipe-example]").hidden = !recipesOnly;
    if (recipesOnly) {
      form.querySelector(".profileRecipes").open = true;
      if (!recipes.length) addStarterRecipe();
      recipes[0].region.open = true;
    } else if (recipes[0]?.untouched) {
      removeRecipe(recipes[0]);
    }
    invalidate();
  }

  form.addEventListener("invalid", event => reveal(event.target), true);
  form.addEventListener("input", event => {
    if (event.target.name === "profileMode") return updateMode();
    invalidate();
    const container = event.target.closest(".profileRecipe");
    if (!container) {
      const lot = lots.find(item => item.box.contains(event.target));
      lot?.refreshCoffee();
      if (lot && [lot.coffee.name, lot.coffee.roaster].includes(event.target)) refreshLinks();
      return;
    }
    const index = recipes.findIndex(recipe => recipe.region === container);
    if (index === -1) return;
    const changesPlan = !event.target.closest(".profilePreparation") && [
      "finalWeight", "brewTime", "timeMax", "time", "duration", "action", "targetWeight",
      "targetTemperature", "targetFlow", "targetPressure"
    ].includes(event.target.name);
    refreshRecipe(recipes[index], index, changesPlan);
  });
  form.addEventListener("submit", event => {
    event.preventDefault();
    invalidate();
    try {
      const sources = firstLot.disabled ? [] : lots.map(lot => ({
        ...data(lot.coffee), origins: lot.origins.map(readOrigin)
      }));
      const profile = buildProfile(sources, [], recipes.map(recipe => readRecipe(recipe, true)));
      snippet.value = htmlBlock(profile);
      status.textContent = copy.generated + " · Beanzen Brew Profile " + profile.schemaVersion;
      copyButton.disabled = false;
      copyButton.focus();
    } catch (failure) {
      if (!(failure instanceof ProfileError)) throw failure;
      error.textContent = copy[failure.message];
      const field = failure.message === "missingRecipe" ? addRecipe : failure.field;
      if (field) {
        field.parentElement.append(error);
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", error.id);
        invalidField = field;
        reveal(field);
        field.focus();
      } else {
        generate.after(error);
      }
      error.hidden = false;
    }
  });

  copyButton.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(snippet.value);
      status.textContent = copy.copied;
    } catch {
      snippet.focus();
      snippet.select();
      status.textContent = copy.selected;
    }
  });
  updateMode();
  root.hidden = false;
}

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-profile-builder]");
  const copy = JSON.parse(document.querySelector("#profile-builder-copy").textContent);
  const catalogs = JSON.parse(document.querySelector("#profile-builder-catalogs").textContent);
  mount(root, copy, catalogs);
}
