const pageSize = 32;
const pluralForms = ["zero", "one", "two", "few", "many", "other"];
const emailSubject = "Beanzen translation suggestion";

export function translationEmail(address, fields) {
  const body = [
    "Language: " + fields.language,
    "Screen: " + fields.screen,
    "Catalog: " + fields.catalog,
    "Key: " + fields.key,
    "Catalog snapshot: " + fields.snapshot,
    ...(fields.variant ? ["Plural form: " + fields.variant] : []),
    ...(fields.version ? ["Beanzen version: " + fields.version] : []),
    "",
    "English: " + fields.source,
    "Current translation: " + (fields.current ?? "(none)"),
    "",
    "Suggested text:",
    fields.proposal,
    ...(fields.notes ? ["", "Comment:", fields.notes] : []),
  ].join("\n");
  const href = `mailto:${address}?subject=${encodeURIComponent(emailSubject)}&body=${encodeURIComponent(body.replace(/\r?\n/g, "\r\n"))}`;
  return {body, href};
}

function node(tag, value, className) {
  const element = document.createElement(tag);
  if (value !== undefined) element.textContent = value;
  if (className) element.className = className;
  return element;
}

function variants(value) {
  return typeof value === "object" ? Object.values(value) : [value];
}

function normalized(value) {
  return value.normalize("NFKC").toLowerCase().trim();
}

function mount(root, copy, catalog) {
  const find = (selector) => root.querySelector(selector);
  const language = find("#translation-language");
  const customLanguage = find("#translation-language-name");
  const screen = find("#translation-screen");
  const search = find("#translation-search");
  const results = find("#translation-results");
  const more = find("[data-more-strings]");
  const form = find("[data-translation-draft]");
  const draft = form.closest(".translationDraft");
  const variant = find("#translation-plural");
  const proposal = find("#translation-proposal");
  const notes = find("#translation-notes");
  const version = find("#translation-version");
  const status = find("[data-draft-status]");
  const preview = find("[data-draft-preview]");
  const previewText = find("#translation-email-text");
  const drafts = new Map();
  const {sourceLanguage, entries, screens} = catalog;
  const nativeName = (locale) => new Intl.DisplayNames([locale], {type: "language"}).of(locale);
  const languageNames = new Map(catalog.languages.map(locale => [locale, nativeName(locale)]));
  let visible = pageSize;
  let selected;

  for (const [locale, name] of languageNames) language.add(new Option(name, locale));
  language.add(new Option(copy.otherLanguage, "other"));
  const pageLanguage = document.documentElement.lang;
  language.value = languageNames.has(pageLanguage) ? pageLanguage : sourceLanguage;
  screen.add(new Option(copy.allScreens, ""));
  for (const group of screens) screen.add(new Option(copy.screens[group], group));
  const snapshot = find("[data-catalog-date]");
  snapshot.dateTime = catalog.date;
  snapshot.textContent = new Intl.DateTimeFormat(pageLanguage, {dateStyle: "long", timeZone: "UTC"})
    .format(new Date(catalog.date));

  function definition(list, label, value, locale) {
    list.append(node("dt", label));
    const text = node("dd");
    text.dir = "auto";
    if (locale) text.lang = locale;
    if (value !== undefined && typeof value === "object") {
      const options = node("ul");
      for (const category of pluralForms.filter(form => Object.hasOwn(value, form))) {
        const item = node("li");
        item.append(node("code", category), " ", value[category]);
        options.append(item);
      }
      text.append(options);
    } else {
      text.textContent = value ?? copy.noTranslation;
    }
    list.append(text);
  }

  function renderString(entry, locale) {
    const list = node("dl", undefined, "translationWords");
    definition(list, copy.original, entry.texts[sourceLanguage], sourceLanguage);
    if (locale !== sourceLanguage) {
      definition(list, copy.current, entry.texts[locale], locale === "other" ? null : locale);
    }
    return list;
  }

  function draftKey() {
    return JSON.stringify([selected.entry.catalog, selected.entry.key, selected.language, variant.value]);
  }

  function saveDraft() {
    if (selected) drafts.set(draftKey(), [proposal.value, notes.value]);
  }

  function clearPreview() {
    status.hidden = true;
    preview.hidden = true;
  }

  function restoreDraft() {
    [proposal.value, notes.value] = drafts.get(draftKey()) ?? ["", ""];
    proposal.setCustomValidity("");
    clearPreview();
  }

  function openDraft(entry, group) {
    const locale = language.value;
    const name = locale === "other" ? customLanguage.value.trim() : languageNames.get(locale);
    if (!name) {
      customLanguage.required = true;
      customLanguage.reportValidity();
      return;
    }
    saveDraft();
    selected = {entry, group, locale, language: locale === "other" ? name : `${name} (${locale})`};
    find("[data-draft-context]").textContent = `${copy.selectedLanguage} · ${name} | ${copy.selectedScreen} · ${copy.screens[group]}`;
    find("[data-draft-string]").replaceChildren(renderString(entry, locale));
    const source = entry.texts[sourceLanguage];
    const current = entry.texts[locale];
    let forms = [];
    if (typeof source === "object") {
      forms = locale === "other" ? pluralForms : pluralForms.filter(form => Object.hasOwn(current ?? source, form));
    }
    variant.replaceChildren(...forms.map(form => new Option(form, form)));
    variant.value = forms.includes("other") ? "other" : forms[0] ?? "";
    find("[data-plural-field]").hidden = forms.length === 0;
    find("[data-placeholder-note]").hidden = !variants(source).some(text => /%(?:\d+\$)?(?:\d|l|@|[a-z])/i.test(text));
    restoreDraft();
    draft.hidden = false;
    find("#translation-draft-title").focus();
  }

  function render() {
    const locale = language.value;
    const group = screen.value;
    const query = normalized(search.value);
    const matches = entries.filter(entry => {
      if (group && !entry.screens.includes(group)) return false;
      if (!query) return true;
      return [entry.key, ...variants(entry.texts[sourceLanguage]), ...variants(entry.texts[locale])]
        .some(value => value && normalized(value).includes(query));
    });

    const sections = new Map();
    for (const entry of matches.slice(0, visible)) {
      const context = group || entry.screens[0];
      if (!sections.has(context)) {
        const section = node("section", undefined, "translationScreen");
        section.append(node("h2", copy.screens[context]));
        sections.set(context, section);
      }
      const row = node("div", undefined, "translationRow");
      row.append(renderString(entry, locale));
      const otherScreens = entry.screens.filter(value => value !== context).map(value => copy.screens[value]);
      if (otherScreens.length) {
        row.append(node("p", `${copy.usedIn} · ${otherScreens.join(", ")}`, "translationMeta"));
      }
      const button = node("button", copy.suggest, "profileTextButton");
      button.type = "button";
      const current = entry.texts[locale] ?? entry.texts[sourceLanguage];
      const label = typeof current === "object" ? current.other : current;
      if (label) button.setAttribute("aria-label", `${copy.suggest} · ${label.slice(0, 100)}`);
      button.addEventListener("click", () => openDraft(entry, context));
      row.append(button);
      sections.get(context).append(row);
    }
    results.replaceChildren(...sections.values());
    find("[data-results-status]").textContent = matches.length
      ? copy.count.replace("{count}", matches.length.toLocaleString(pageLanguage)) : copy.none;
    more.hidden = visible >= matches.length;
  }

  function applyFilters() {
    find("[data-custom-language]").hidden = language.value !== "other";
    visible = pageSize;
    render();
  }

  function email() {
    proposal.setCustomValidity(proposal.value.trim() ? "" : copy.proposalRequired);
    if (!form.reportValidity()) return;
    const {entry, group, locale} = selected;
    const format = variant.value;
    const source = entry.texts[sourceLanguage];
    const current = entry.texts[locale];
    return translationEmail(root.dataset.email, {
      language: selected.language,
      screen: copy.screens[group],
      catalog: {permissions: "InfoPlist.xcstrings", app: "Localizable.xcstrings"}[entry.catalog] ?? entry.catalog,
      key: entry.key,
      snapshot: `${catalog.date} (${catalog.revision})`,
      variant: format,
      version: version.value.trim(),
      source: format ? source[format] ?? source.other : source,
      current: format ? current?.[format] : current,
      proposal: proposal.value,
      notes: notes.value.trim(),
    });
  }

  search.addEventListener("input", applyFilters);
  language.addEventListener("change", applyFilters);
  screen.addEventListener("change", applyFilters);
  variant.addEventListener("change", restoreDraft);
  more.addEventListener("click", () => {
    const previous = visible;
    visible += pageSize;
    render();
    results.querySelectorAll("button")[previous]?.focus();
  });
  for (const field of [proposal, notes, version]) {
    field.addEventListener("input", () => {
      proposal.setCustomValidity("");
      saveDraft();
      clearPreview();
    });
  }
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const message = email();
    if (!message) return;
    previewText.value = message.body;
    preview.hidden = false;
    window.location.href = message.href;
  });
  find("[data-copy-draft]").addEventListener("click", async () => {
    const message = email();
    if (!message) return;
    try {
      await navigator.clipboard.writeText(message.body);
      status.textContent = copy.copied;
    } catch {
      previewText.value = message.body;
      preview.hidden = false;
      previewText.select();
      status.textContent = copy.copyHelp;
    }
    status.hidden = false;
  });
  render();
  find("[data-catalog-content]").hidden = false;
}

async function load(root) {
  const copy = JSON.parse(document.getElementById("translation-copy").textContent);
  const status = root.querySelector("[data-catalog-status]");
  status.hidden = false;
  status.textContent = copy.loading;
  try {
    const response = await fetch(root.dataset.src);
    if (!response.ok) throw new Error("Catalog unavailable");
    mount(root, copy, await response.json());
    status.hidden = true;
  } catch {
    status.textContent = copy.unavailable;
    root.querySelector("[data-catalog-fallback]").hidden = false;
  }
}

if (typeof document !== "undefined") {
  const root = document.querySelector("[data-translation-catalog]");
  if (root) load(root);
}
