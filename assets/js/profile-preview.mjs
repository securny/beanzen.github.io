import { formatTime, showRecipeCharts } from "./profile-charts.mjs";

function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}

function heading(title, subtitle) {
  const header = element("div", undefined, "profilePhoneHeader");
  header.append(element("h4", title));
  if (subtitle) header.prepend(element("p", subtitle));
  return header;
}

function section(title, body = element("div", undefined, "profileRows")) {
  const group = element("section", undefined, "profilePhoneGroup");
  group.append(element("h5", title), body);
  return group;
}

function rows(entries) {
  const list = element("dl", undefined, "profileRows profilePhoneRows");
  for (const [label, value] of entries) {
    if (value === undefined || value === "") continue;
    const row = element("div", undefined, "profilePhoneRow");
    const description = element("dd");
    description.append(value);
    row.append(element("dt", label), description);
    list.append(row);
  }
  return list;
}

function appendRows(parent, title, entries) {
  const list = rows(entries);
  if (list.childElementCount) parent.append(section(title, list));
}

function lookup(catalog, key) {
  return Object.hasOwn(catalog, key) ? catalog[key] : key;
}

function summaryText(...parts) {
  return parts.filter(part => part !== undefined && part !== "").join(" · ");
}

export function renderPhonePreview(screen, { coffee, recipes }, { copy, labels, catalogs, safeURL, loadPhoto }) {
  const { fields } = copy;
  const numbers = new Intl.NumberFormat(document.documentElement.lang, { maximumSignificantDigits: 8 });
  const plurals = new Intl.PluralRules(document.documentElement.lang);
  const number = value => value === undefined ? undefined : numbers.format(value);
  const range = (value, format = number) => Array.isArray(value) ? value.map(format).join("–") : format(value);
  const time = value => value === undefined ? undefined : formatTime(value);
  const name = recipe => recipe.name || copy.recipe;

  function link(value, description) {
    if (!value) return;
    const url = safeURL(value);
    if (!url) return value;
    const anchor = element("a", description || value);
    anchor.href = url.href;
    anchor.target = "_blank";
    anchor.rel = "noopener noreferrer";
    return anchor;
  }

  function renderCoffee(card) {
    const roast = lookup(catalogs.roast, coffee.roast);
    card.append(heading(coffee.name || copy.coffee, summaryText(coffee.roaster, roast)));

    const photo = coffee.photos?.find(item => item.uri && safeURL(item.uri));
    if (photo) {
      const caption = photo.caption || labels.photo;
      const photoLink = link(photo.uri, caption);
      photoLink.className = "profilePhonePhoto";
      if (loadPhoto) {
        const image = element("img");
        image.alt = caption;
        image.loading = "lazy";
        image.referrerPolicy = "no-referrer";
        image.addEventListener("error", () => photoLink.replaceChildren(caption), { once: true });
        image.src = photoLink.href;
        photoLink.replaceChildren(image);
      }
      card.append(photoLink);
    }

    appendRows(card, copy.coffee, [
      [fields.roaster, coffee.roaster], [fields.name, coffee.name], [fields.roast, roast],
      [fields.code, coffee.code], [fields.url, link(coffee.url)]
    ]);
    if (coffee.scores?.length) {
      const scores = element("div", undefined, "profileRows");
      for (const score of coffee.scores) {
        const system = lookup(catalogs.scoreSystem, score.system);
        const summary = summaryText(system, number(score.score));
        if (!score.description) {
          scores.append(element("p", summary, "profilePhoneEntry"));
        } else {
          const details = element("details", undefined, "profilePhoneDetails");
          details.append(element("summary", summary), rows([[fields.description, score.description]]));
          scores.append(details);
        }
      }
      card.append(section(copy.scores, scores));
    }
    for (const bean of coffee.beans ?? []) {
      appendRows(card, bean.name || copy.origin, [
        [fields.country, lookup(catalogs.country, bean.country)],
        [fields.processing, lookup(catalogs.processing, bean.processing)],
        [fields.region, bean.region],
        [fields.variety, bean.variety?.map(variety => lookup(catalogs.variety, variety)).join(", ")],
        [fields.percentage, number(bean.percentage)], [labels.elevation, range(bean.elevation)],
        [labels.harvest, bean.harvest], [fields.farm, bean.farm],
        [fields.producer, bean.producer], [fields.url, link(bean.url)]
      ]);
    }
    const bag = coffee.bags?.[0];
    if (bag) appendRows(card, labels.bags, [
      [fields.code, bag.code], [labels.roastDate, bag.roastDate],
      [labels.bagWeight, bag.weight === undefined ? undefined : number(bag.weight) + " " + copy.weightUnit],
      [copy.notes, bag.info]
    ]);
  }

  function brewerName(recipe) {
    return [recipe.brewer?.brand, recipe.brewer?.model].filter(Boolean).join(" ")
      || recipe.brewer?.type || lookup(copy.methods, recipe.method);
  }

  function temperature(recipe) {
    const value = range(recipe.brewTemperature);
    return value === undefined ? undefined : value + " °C";
  }

  function recipeSubtitle(recipe) {
    const count = recipe.steps.length;
    const stepLabel = copy.stepCounts[plurals.select(count)] ?? copy.stepCounts.other;
    return summaryText(brewerName(recipe), number(count) + " " + stepLabel, temperature(recipe));
  }

  function renderRecipe(recipe, back) {
    const page = element("div");
    const backButton = element("button", labels.back, "profilePhoneBack");
    backButton.type = "button";
    backButton.addEventListener("click", back);
    page.append(backButton, heading(name(recipe), recipeSubtitle(recipe)));

    const charts = element("div", undefined, "profileCharts profilePhoneCharts");
    const ratio = recipe.brewRatio ?? (recipe.dose > 0 && recipe.finalWeight > 0 ? recipe.finalWeight / recipe.dose : undefined);
    const dose = recipe.dose ?? (ratio && recipe.finalWeight ? recipe.finalWeight / ratio : undefined);
    const finalWeight = recipe.finalWeight ?? (ratio && dose ? dose * ratio : undefined);
    const targetMass = target => target.weight ?? (dose && target.brewRatio !== undefined ? dose * target.brewRatio : undefined);
    const firstTimed = recipe.steps.findIndex(step => step.time !== undefined);
    const timed = recipe.steps.slice(firstTimed);
    const sequential = timed.some(step => step.time === undefined);
    showRecipeCharts(charts, sequential ? null : { ...recipe, steps: timed.map(step =>
      step.target ? { ...step, target: { ...step.target, weight: targetMass(step.target) } } : step) }, copy);
    for (const chart of Array.from(charts.children)) {
      const figure = element("figure");
      figure.append(element("figcaption", chart.getAttribute("aria-label")), chart);
      charts.append(figure);
    }
    page.append(charts);

    const metrics = rows([
      [copy.metricDose, number(dose)], [copy.metricWeight, number(finalWeight)],
      [copy.metricTemperature, range(recipe.brewTemperature)], [copy.metricTime, range(recipe.brewTime, time)],
      [copy.ratio, Number.isFinite(ratio) ? "1:" + number(Math.round(ratio * 10) / 10) : undefined]
    ]);
    if (metrics.childElementCount) {
      metrics.classList.add("profilePhoneMetrics");
      page.append(metrics);
    }

    const steps = element("div", undefined, "profileRows");
    for (const [index, step] of recipe.steps.entries()) {
      const target = step.target ?? step;
      const mass = targetMass(target);
      const weight = mass !== undefined ? number(mass) + " " + copy.weightUnit
        : target.brewRatio !== undefined ? "×" + number(target.brewRatio) : undefined;
      const title = lookup(copy.actions, step.action === "pause" ? "wait" : step.action) || copy.step + " " + (index + 1);
      const details = element("details", undefined, "profilePhoneDetails");
      const fieldsList = rows([
        [fields.duration, number(step.duration)], [fields.targetWeight, number(mass)],
        [fields.targetTemperature, target.temperatureMode === "unheated" ? labels.unheated : number(target.temperature)], [fields.targetFlow, target.flow === "current" ? labels.current : number(target.flow)],
        [fields.targetPressure, target.pressure === "current" ? labels.current : number(target.pressure)], [fields.comment, step.comment]
      ]);
      const start = step.time === undefined && index > firstTimed ? labels.afterStep : time(step.time);
      const summary = element("summary", summaryText(start, title, weight));
      if (fieldsList.childElementCount) {
        details.append(summary, fieldsList);
        steps.append(details);
      } else {
        steps.append(element("p", summary.textContent, "profilePhoneEntry"));
      }
    }
    page.append(section(copy.steps, steps));

    appendRows(page, copy.brewer, [
      [fields.brewerType, recipe.brewer?.type], [fields.brewerBrand, recipe.brewer?.brand],
      [fields.brewerModel, recipe.brewer?.model], [copy.notes, recipe.brewer?.notes || recipe.brewer?.info]
    ]);
    const method = lookup(copy.methods, recipe.method);
    if (method) page.append(section(copy.method, element("p", method, "profileRows profilePhoneEntry")));
    for (const grinder of Array.isArray(recipe.grinder) ? recipe.grinder : [recipe.grinder]) {
      appendRows(page, copy.grinder, [
        [fields.grinderBrand, grinder?.brand], [fields.grinderModel, grinder?.model],
        [fields.grindSetting, grinder?.grindSetting], [labels.grindSize, number(grinder?.grindSizeMicrons)],
        [fields.grindInfo, grinder?.info], [copy.notes, grinder?.notes]
      ]);
    }
    appendRows(page, copy.water, [
      [fields.waterName, recipe.water?.name], [fields.waterTDS, number(recipe.water?.tds)],
      ...(recipe.water?.composition ?? []).map(({ compound, amount, unit }) =>
        [compound, number(amount) + " " + copy.waterUnits[unit]]),
      [fields.waterNotes, recipe.water?.notes]
    ]);
    if (recipe.notes) page.append(section(copy.notes, element("p", recipe.notes, "profileRows profilePhoneEntry")));
    appendRows(page, copy.author, [
      [fields.authorName, recipe.author?.name], [fields.authorURL, link(recipe.author?.url)]
    ]);
    return page;
  }

  const profile = element("div");
  if (coffee) renderCoffee(profile);
  else profile.append(heading(labels.catalog));

  const list = element("div", undefined, "profileRows");
  if (!recipes.length) list.append(element("p", labels.noRecipes, "profilePhoneEntry"));
  for (const recipe of recipes) {
    const button = element("button", undefined, "profilePhoneRecipe");
    button.type = "button";
    button.append(element("span", name(recipe)));
    button.append(element("small", recipeSubtitle(recipe)));
    button.addEventListener("click", () => {
      const scroll = screen.scrollTop;
      const page = renderRecipe(recipe, () => {
        screen.replaceChildren(profile);
        button.focus({ preventScroll: true });
        screen.scrollTop = scroll;
      });
      screen.replaceChildren(page);
      screen.scrollTop = 0;
      const title = page.querySelector("h4");
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    });
    list.append(button);
  }
  if (coffee) profile.append(section(copy.recipes, list));
  else profile.append(list);
  screen.replaceChildren(profile);
  screen.scrollTop = 0;
}
