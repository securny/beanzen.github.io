import validate05 from "./brew-profile-0.5.validator.mjs";
import validate06 from "./brew-profile-0.6.validator.mjs";
import validate08 from "./brew-profile-0.8.validator.mjs";
import validate07 from "./brew-profile-0.7.validator.mjs";
import { renderPhonePreview } from "./profile-preview.mjs";

const relation = "https://beanzen.ru/rel/brew-profile";
const profileID = "beanzen-brew-profile";
const htmlLimit = 256 * 1024;
const jsonLimit = 2 * 1024 * 1024;

class CheckError extends Error {
  constructor(code, detail = "") {
    super(code);
    this.detail = detail;
  }
}

function byteLength(text) {
  return new TextEncoder().encode(text).length;
}

function mime(value) {
  return value?.split(";")[0].trim().toLowerCase();
}

function publicURL(value, base) {
  let url;
  try {
    url = new URL(value, base);
  } catch {
    throw new CheckError(!base && !value.includes(":") ? "missingURL" : "invalidURL");
  }
  if (url.protocol !== "https:" || url.username || url.password) throw new CheckError("invalidURL");
  const host = url.hostname.replace(/\.$/, "").toLowerCase();
  // The browser check is for published shop domains.
  if (!host.includes(".") || /^[0-9.]+$/.test(host)
      || /(?:^|\.)(?:localhost|local|localdomain|lan|internal|home|corp|home\.arpa)$/.test(host)) {
    throw new CheckError("invalidURL");
  }
  return url;
}

function previewURL(value) {
  try {
    return publicURL(value);
  } catch (error) {
    if (!(error instanceof CheckError)) throw error;
  }
}

function relations(value) {
  return (value ?? "").toLowerCase().split(/\s+/);
}

function headerLinks(value) {
  return Array.from((value ?? "").matchAll(/<([^<>]*)>((?:[^",<]|"(?:\\.|[^"\\])*")*)/g), ([, href, attributes]) => {
    const params = new Map();
    for (const [, name, quoted, bare] of attributes.matchAll(/;\s*([\w-]+)\s*=\s*(?:"((?:\\.|[^"\\])*)"|([^;\s]+))/g)) {
      if (!params.has(name.toLowerCase())) params.set(name.toLowerCase(), quoted?.replace(/\\(.)/g, "$1") ?? bare);
    }
    return { href, rel: params.get("rel"), type: params.get("type") };
  });
}

function selectLink(links, base) {
  const targets = new Set();
  for (const link of links) {
    if (!relations(link.rel).includes(relation)) continue;
    if (!link.href) throw new CheckError("invalidURL");
    if (link.type !== undefined && mime(link.type) !== "application/json") throw new CheckError("type");
    const target = publicURL(link.href, base);
    target.hash = "";
    targets.add(target.href);
  }
  if (targets.size > 1) throw new CheckError("ambiguous");
  return targets.values().next().value;
}

function fromHTML(html, base, truncated = false) {
  if (!truncated) {
    const bytes = new TextEncoder().encode(html);
    if (bytes.length > htmlLimit) {
      html = new TextDecoder().decode(bytes.subarray(0, htmlLimit));
      truncated = true;
    }
  }
  // This document has no browsing context. Never attach its nodes to the page.
  const source = document.implementation.createHTMLDocument("");
  source.documentElement.innerHTML = html;
  const tags = Array.from(source.head.querySelectorAll("link[rel]"), tag => ({
    href: tag.getAttribute("href"),
    rel: tag.getAttribute("rel"),
    type: tag.getAttribute("type") ?? undefined
  }));
  const link = selectLink(tags, base);
  if (link && (!truncated || /<\/head\s*>/i.test(html))) return { link, kind: "html" };
  if (truncated) throw new CheckError("size");

  const blocks = Array.from(source.querySelectorAll("#" + profileID))
    .filter(block => !block.closest("svg, math"));
  if (blocks.length > 1) throw new CheckError("ambiguous");
  if (!blocks.length) throw new CheckError("missing");
  const [block] = blocks;
  if (block.localName !== "script" || block.hasAttribute("src") || mime(block.getAttribute("type")) !== "application/json") {
    throw new CheckError("inlineType");
  }
  return { text: block.textContent, kind: "inline" };
}

export function inspectProfile(text) {
  if (text.length > jsonLimit || byteLength(text) > jsonLimit) throw new CheckError("size");
  let value;
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch {
    throw new CheckError("json");
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new CheckError("document");
  const validateSchema = value.schemaVersion === "0.5" ? validate05 : value.schemaVersion === "0.6" ? validate06 : value.schemaVersion === "0.7" ? validate07 : value.schemaVersion === "0.8" ? validate08 : null;
  if (!validateSchema) throw new CheckError("version");
  if (Object.hasOwn(value, "brews")) throw new CheckError("brews");
  if (Object.hasOwn(value, "gear")) throw new CheckError("gear");
  if (!validateSchema(value)) return { errors: validateSchema.errors };
  const coffees = value.coffee ?? [];
  const recipes = value.recipes ?? [];
  if (!coffees.length && !recipes.length) throw new CheckError("content");
  const ids = rows => new Set(rows.map(item => item.id.toLowerCase()));
  const coffeeIDs = ids(coffees), recipeIDs = ids(recipes);
  if (coffeeIDs.size !== coffees.length || recipeIDs.size !== recipes.length) throw new CheckError("duplicateID");
  function references(values, targets) {
    const refs = (values ?? []).map(id => id.toLowerCase());
    if (new Set(refs).size !== refs.length || !refs.every(id => targets.has(id))) throw new CheckError("refs");
  }
  for (const coffee of coffees) {
    if ((coffee.bags?.length ?? 0) > 1) throw new CheckError("bagScope");
    if (coffee.photos?.some(photo => Object.hasOwn(photo, "file"))) throw new CheckError("archivePhoto");
    references(coffee.recipeIds, recipeIDs);
  }
  for (const recipe of recipes) references(recipe.recommendedFor?.coffeeIds, coffeeIDs);
  for (let i = 0; i < recipes.length; i++) {
    const recipe = recipes[i];
    let hasTimedStep = false;
    for (const [index, step] of recipe.steps.entries()) {
      if (Object.hasOwn(step, "time")) {
        hasTimedStep = true;
      } else if (hasTimedStep && ["0.7", "0.8"].includes(value.schemaVersion)) {
        continue;
      } else if (hasTimedStep || !step.action?.trim() || Object.keys(step).some(key => key !== "action" && key !== "comment")) {
        throw new CheckError("preparation", "/recipes/" + i + "/steps/" + index);
      }
    }
    for (const field of ["brewTemperature", "brewTime"]) {
      const range = recipe[field];
      if (Array.isArray(range) && range[0] > range[1]) throw new CheckError("range", "/recipes/" + i + "/" + field);
    }
  }
  return { coffee: coffees.length === 1 ? coffees[0] : undefined, coffees, recipes };
}

async function fetchResponse(url, signal) {
  const response = await fetch(url, { credentials: "omit", referrerPolicy: "no-referrer", signal });
  if (response.status === 206 || response.headers.has("content-range")) throw new CheckError("partial");
  if (response.status !== 200) throw new CheckError("http", String(response.status));
  return response;
}

async function readBounded(response, limit, allowPrefix = false) {
  if (!response.body) return { text: "", truncated: false };
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0;
  let text = "";
  let complete = false;
  const decode = (value, options) => {
    try {
      return decoder.decode(value, options);
    } catch {
      throw new CheckError("utf8");
    }
  };
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        complete = true;
        return { text: text + decode(), truncated: false };
      }
      if (bytes + value.length > limit) {
        if (!allowPrefix) throw new CheckError("size");
        return { text: text + decode(value.subarray(0, limit - bytes), { stream: true }), truncated: true };
      }
      bytes += value.length;
      text += decode(value, { stream: true });
    }
  } finally {
    if (!complete) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function readProfileResponse(response, kind) {
  if (mime(response.headers.get("content-type")) !== "application/json") throw new CheckError("type");
  if (headerLinks(response.headers.get("link")).some(link =>
    relations(link.rel).some(rel => rel === "next" || rel === "prev"))) throw new CheckError("partial");
  const body = await readBounded(response, jsonLimit);
  return { text: body.text, kind };
}

async function loadLinked(declaration, signal) {
  if (!declaration.link) return declaration;
  try {
    return await readProfileResponse(await fetchResponse(declaration.link, signal), declaration.kind);
  } catch (error) {
    if (error instanceof TypeError && !signal.aborted) throw new CheckError("linkedNetwork", declaration.link);
    throw error;
  }
}

async function loadPage(url, signal) {
  const response = await fetchResponse(url, signal);
  const type = mime(response.headers.get("content-type"));
  if (type === "application/json") return readProfileResponse(response, "json");
  const header = selectLink(headerLinks(response.headers.get("link")), response.url);
  if (header) {
    await response.body?.cancel().catch(() => {});
    return loadLinked({ link: header, kind: "header" }, signal);
  }
  if (type !== "text/html") throw new CheckError("type");
  const body = await readBounded(response, htmlLimit, true);
  return loadLinked(fromHTML(body.text, response.url, body.truncated), signal);
}

async function loadPaste(text, url, header, signal) {
  if (!text && !header) throw new CheckError("empty");
  if (text.startsWith("{") || text.startsWith("[") || text.startsWith("\uFEFF")) {
    return { text, kind: "pasted" };
  }
  const base = url ? publicURL(url) : undefined;
  const link = selectLink(headerLinks(header), base);
  if (link) return loadLinked({ link, kind: "header" }, signal);
  if (!text.startsWith("<")) return { text, kind: "pasted" };
  return loadLinked(fromHTML(text, base), signal);
}

function renderResult(output, copy, result, kind) {
  if (result.errors) {
    const list = document.createElement("ul");
    for (const issue of result.errors.slice(0, 12)) {
      const item = document.createElement("li");
      const path = document.createElement("code");
      path.textContent = issue.instanceLocation;
      const keyword = issue.keywordLocation.split("/").at(-1);
      item.append(path, " — " + (copy.schemaRules[keyword] ?? copy.schema));
      list.append(item);
    }
    if (result.errors.length > 12) {
      const item = document.createElement("li");
      item.textContent = copy.more;
      list.append(item);
    }
    output.replaceChildren(list);
    return;
  }
  const summary = document.createElement("p");
  const origin = document.createElement("p");
  const coffee = result.coffee
    ? [copy.coffee, result.coffee.name || result.coffee.id].join(" · ")
    : result.coffees.length ? copy.coffee + " " + result.coffees.length : copy.catalog;
  summary.textContent = [copy.success, copy.sourceNames[kind]].join(" · ");
  origin.textContent = [coffee, copy.recipes + " " + result.recipes.length].join(" · ");
  output.replaceChildren(summary, origin);
  if (kind !== "pasted") {
    const note = document.createElement("p");
    note.textContent = copy.scopeHint;
    output.append(note);
  }
}

function mount(root, copy, previewCopy, catalogs) {
  const form = root.querySelector("form");
  const output = root.querySelector("[data-check-result]");
  const preview = root.querySelector("[data-check-preview]");
  const screen = preview.querySelector("[data-preview-screen]");
  const buttons = Array.from(form.querySelectorAll("button"));
  form.hidden = false;
  form.addEventListener("submit", async event => {
    event.preventDefault();
    const mode = event.submitter?.value ?? "url";
    const data = new FormData(form);
    const url = String(data.get("url")).trim();
    const signal = AbortSignal.timeout(10_000);
    buttons.forEach(button => { button.disabled = true; });
    output.textContent = copy.working;
    preview.hidden = true;
    screen.replaceChildren();
    try {
      let found;
      if (mode === "paste") {
        found = await loadPaste(String(data.get("source")).trim(), url, String(data.get("header")).trim(), signal);
      } else {
        const target = mode === "example" ? new URL(root.dataset.example, location.href) : publicURL(url);
        found = await loadPage(target, signal);
      }
      const result = inspectProfile(found.text);
      renderResult(output, copy, result, found.kind);
      if (!result.errors) {
        renderPhonePreview(screen, result, {
          copy: previewCopy, labels: copy.preview, catalogs, safeURL: previewURL, loadPhoto: mode !== "paste"
        });
        preview.hidden = false;
      }
    } catch (error) {
      output.textContent = error instanceof CheckError
        ? [copy[error.message], error.detail].filter(Boolean).join(" ")
        : signal.aborted ? copy.timeout : copy.network;
      if (error.message === "linkedNetwork" || (error instanceof TypeError && !signal.aborted)) {
        root.querySelector("[data-check-paste]").open = true;
      }
    } finally {
      buttons.forEach(button => { button.disabled = false; });
    }
  });
}

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-profile-check]");
  const read = id => JSON.parse(document.getElementById(id).textContent);
  if (root) mount(root, read("profile-check-copy"), read("profile-check-preview-copy"), read("profile-check-catalogs"));
}
