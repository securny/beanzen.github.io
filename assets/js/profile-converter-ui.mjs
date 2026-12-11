import { convertProfile, ConverterError, profileSizeLimit } from "./profile-converter.mjs";

const container = document.querySelector("[data-profile-converter]");
const copy = JSON.parse(document.getElementById("profile-converter-copy").textContent);
const form = document.getElementById("profile-converter-form");
const from = form.elements.from;
const to = form.elements.to;
const file = form.elements.file;
const source = form.elements.source;
const result = form.elements.result;
const status = container.querySelector("[data-converter-status]");
const convert = form.querySelector("[data-convert]");
const changesSection = form.querySelector("[data-converter-changes]");
const changesSummary = form.querySelector("[data-converter-changes-summary]");
const changesList = form.querySelector("[data-converter-changes-list]");
const confirmation = form.querySelector("[data-converter-confirmation]");
const output = form.querySelector("[data-converter-output]");
const download = form.querySelector("[data-converter-download]");

let lastMachine = "gaggiuino";
let loadRevision = 0;
let pendingProfile;

function showStatus(message, path) {
  status.textContent = message;
  if (path) {
    const field = document.createElement("code");
    field.textContent = path;
    status.append(" ", field);
  }
}

function clearResult() {
  pendingProfile = undefined;
  result.value = "";
  output.hidden = true;
  changesSection.hidden = true;
  confirmation.hidden = true;
  changesList.replaceChildren();
  showStatus("");
}

function updateDestination() {
  const fromBeanzen = from.value === "beanzen";
  for (const option of to.options) {
    option.disabled = option.hidden = (option.value === "beanzen") === fromBeanzen;
  }
  to.value = fromBeanzen ? lastMachine : "beanzen";
}

function cancelLoad() {
  loadRevision++;
  convert.disabled = false;
}

async function loadSource(read, failure) {
  const revision = ++loadRevision;
  source.value = "";
  clearResult();
  convert.disabled = true;
  showStatus(copy.loading);
  try {
    const contents = await read();
    if (revision !== loadRevision) return;
    if (new TextEncoder().encode(contents).byteLength > profileSizeLimit) {
      showStatus(copy.errors.size);
      return;
    }
    source.value = contents;
    showStatus(copy.loaded);
  } catch {
    if (revision === loadRevision) showStatus(copy.errors[failure]);
  } finally {
    if (revision === loadRevision) convert.disabled = false;
  }
}

function displayValue(value, emptyLabel) {
  if (value === undefined) return document.createTextNode(emptyLabel);
  const code = document.createElement("code");
  code.textContent = JSON.stringify(value);
  return code;
}

function showChanges(changes, needsConfirmation) {
  changesSummary.textContent = needsConfirmation ? copy.review : copy.importedChanges;
  for (const change of changes) {
    const item = document.createElement("li");
    const field = document.createElement("code");
    field.textContent = change.path;
    item.append(field, " · ", displayValue(change.from, copy.added), " → ", displayValue(change.to, copy.omitted));
    changesList.append(item);
  }
  confirmation.hidden = !needsConfirmation;
  changesSection.hidden = false;
}

function showOutput() {
  if (!pendingProfile) return;
  result.value = JSON.stringify(pendingProfile.profile, null, 2) + "\n";
  confirmation.hidden = true;
  output.hidden = false;
  showStatus(pendingProfile.restored ? copy.restored : copy.ready);
}

from.addEventListener("change", () => {
  cancelLoad();
  file.value = "";
  updateDestination();
  clearResult();
});

to.addEventListener("change", () => {
  if (from.value === "beanzen") lastMachine = to.value;
  clearResult();
});

source.addEventListener("input", () => {
  cancelLoad();
  file.value = "";
  clearResult();
});

file.addEventListener("change", () => {
  const chosen = file.files[0];
  if (!chosen) return;
  if (chosen.size > profileSizeLimit) {
    cancelLoad();
    source.value = "";
    clearResult();
    showStatus(copy.errors.size);
    return;
  }
  loadSource(async () => new TextDecoder("utf-8", { fatal: true }).decode(await chosen.arrayBuffer()), "file");
});

form.querySelector("[data-converter-example]").addEventListener("click", () => {
  const format = from.value;
  file.value = "";
  loadSource(async () => {
    const response = await fetch(`${container.dataset.examples}${format}.json`);
    if (!response.ok) throw new Error("Example unavailable");
    return response.text();
  }, "example");
});

form.addEventListener("submit", event => {
  event.preventDefault();
  if (convert.disabled) return;
  clearResult();
  try {
    pendingProfile = convertProfile(source.value, from.value, to.value);
    const hasChanges = pendingProfile.changes.length > 0;
    const needsConfirmation = to.value !== "beanzen" && hasChanges;
    if (hasChanges) showChanges(pendingProfile.changes, needsConfirmation);
    if (needsConfirmation) {
      changesSection.querySelector("h3").focus();
    } else {
      showOutput();
    }
  } catch (error) {
    const knownError = error instanceof ConverterError;
    showStatus((knownError && copy.errors[error.code]) || copy.errors.other, knownError ? error.path : undefined);
  }
});

form.querySelector("[data-converter-confirm]").addEventListener("click", () => {
  if (confirmation.hidden) return;
  showOutput();
  download.focus();
});

download.addEventListener("click", () => {
  if (output.hidden || !result.value) return;
  const url = URL.createObjectURL(new Blob([result.value], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `profile-${to.value}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to consume the URL after the click.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

updateDestination();
form.hidden = false;
