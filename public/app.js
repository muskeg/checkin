import { confirmDestructiveAction } from "./confirmation-dialog.js";

const form = document.querySelector("#qsoForm");
const callsignInput = document.querySelector("#callsignInput");
const suggestions = document.querySelector("#suggestions");
const lookupStatus = document.querySelector("#lookupStatus");
const formMessage = document.querySelector("#formMessage");
const saveButton = document.querySelector("#saveButton");
const occurredAtInput = document.querySelector("#occurredAtInput");
const entryMode = document.querySelector("#entryMode");
const netPanel = document.querySelector("#netPanel");
const lockNetButton = document.querySelector("#lockNetButton");
const netLockNote = document.querySelector("#netLockNote");
const modeDescription = document.querySelector("#modeDescription");
const qsoList = document.querySelector("#qsoList");
const emptyState = document.querySelector("#emptyState");
const themeButton = document.querySelector("#themeButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
let lookupTimer;
let lookupController;
let suggestionRecords = [];
let qsos = [];
let currentMode = "free";
let netLocked = false;

function syncThemeControl() {
  const isDark = document.documentElement.dataset.theme === "dark";
  themeButton.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  themeButton.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
  themeButton.querySelector(".theme-label").textContent = isDark ? "Light" : "Dark";
  themeMeta.content = isDark ? "#0e1511" : "#f3f0e8";
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("checkin-theme", theme);
  syncThemeControl();
}

function localDateTimeValue(date = new Date()) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function setMessage(text, tone = "") {
  formMessage.textContent = text;
  formMessage.className = `form-message ${tone}`.trim();
}

function setCurrentTimestamp() {
  occurredAtInput.value = localDateTimeValue();
}

function hideSuggestions() {
  suggestions.hidden = true;
  suggestions.replaceChildren();
}

function fillContact(record) {
  form.elements.name.value = record.name || "";
  form.elements.city.value = record.city || "";
  form.elements.province.value = record.province || "";
  form.elements.country.value = record.country || "Canada";
  callsignInput.value = record.callsign || callsignInput.value.toUpperCase();
  lookupStatus.textContent = record.source === "ISED" ? "ISED match" : "Saved contact";
  hideSuggestions();
  form.elements.name.focus();
}

function renderSuggestions(records, warning) {
  suggestionRecords = records;
  suggestions.replaceChildren();
  if (warning) lookupStatus.textContent = "ISED offline";
  else lookupStatus.textContent = records.length ? `${records.length} match${records.length === 1 ? "" : "es"}` : "";
  if (!records.length) {
    suggestions.hidden = true;
    return;
  }

  records.forEach((record, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "suggestion";
    button.setAttribute("role", "option");
    button.dataset.index = index;
    const location = [record.city, record.province].filter(Boolean).join(", ");
    button.innerHTML = `
      <span class="suggestion-call">${escapeHtml(record.callsign)}</span>
      <span>${escapeHtml(record.name || location || "Unnamed operator")}</span>
      <small>${escapeHtml(location)} <b>${escapeHtml(record.source)}</b></small>
    `;
    button.addEventListener("click", () => fillContact(record));
    suggestions.append(button);
  });
  suggestions.hidden = false;
}

async function searchContacts() {
  const query = callsignInput.value.trim();
  callsignInput.value = callsignInput.value.toUpperCase();
  clearTimeout(lookupTimer);
  lookupController?.abort();
  if (query.length < 2) {
    lookupStatus.textContent = "";
    hideSuggestions();
    return;
  }

  lookupStatus.textContent = "Searching…";
  lookupTimer = setTimeout(async () => {
    lookupController = new AbortController();
    try {
      const response = await fetch(`/api/callsigns/suggest?q=${encodeURIComponent(query)}`, {
        signal: lookupController.signal,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      renderSuggestions(result.records, result.warning);
    } catch (error) {
      if (error.name === "AbortError") return;
      lookupStatus.textContent = "Lookup failed";
      hideSuggestions();
    }
  }, 120);
}

function payloadFromForm() {
  const payload = Object.fromEntries(new FormData(form).entries());
  payload.heardOnly = form.elements.heardOnly.checked;
  payload.occurredAt = new Date(payload.occurredAt).toISOString();
  if (currentMode === "net") {
    payload.netName = document.querySelector("#netNameInput").value;
    payload.frequency = document.querySelector("#netFrequencyInput").value;
    payload.band = document.querySelector("#netBandInput").value;
    payload.radioMode = document.querySelector("#netRadioModeInput").value;
  }
  return payload;
}

function clearPersonFields() {
  for (const name of ["callsign", "name", "gridLocator", "city", "province", "country", "rstSent", "rstReceived", "comments"]) {
    form.elements[name].value = "";
  }
  form.elements.heardOnly.checked = false;
  lookupStatus.textContent = "";
  hideSuggestions();
}

async function saveQso(event) {
  event.preventDefault();
  if (!form.reportValidity()) return;
  if (currentMode === "net" && netLocked) {
    setMessage(`Logging against locked frequency ${document.querySelector("#netFrequencyInput").value}.`);
  }

  saveButton.disabled = true;
  const originalLabel = saveButton.firstElementChild.textContent;
  saveButton.firstElementChild.textContent = "Saving…";
  try {
    const response = await fetch("/api/qsos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payloadFromForm()),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "QSO could not be saved.");
    qsos.unshift(result.qso);
    renderLogbook();
    setMessage(result.warning || `${result.qso.callsign || "Timestamp"} checked in.`, result.warning ? "warning" : "success");
    if (currentMode === "net") {
      clearPersonFields();
    } else {
      form.reset();
      setCurrentTimestamp();
    }
    setCurrentTimestamp();
    callsignInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    saveButton.disabled = false;
    saveButton.firstElementChild.textContent = originalLabel;
  }
}

function setMode(mode) {
  currentMode = mode;
  entryMode.value = mode;
  netPanel.hidden = mode !== "net";
  document.querySelectorAll(".free-detail").forEach((field) => {
    field.hidden = mode === "net";
    field.querySelector("input").disabled = mode === "net";
  });
  document.querySelectorAll(".segment").forEach((button) =>
    button.classList.toggle("active", button.dataset.mode === mode),
  );
  modeDescription.textContent = mode === "net"
    ? "Lock shared station details, then log every station in the line."
    : "Open logging for any band or frequency.";
  saveButton.firstElementChild.textContent = mode === "net" ? "Log check-in" : "Log QSO";
  if (mode === "net") document.querySelector("#netFrequencyInput").focus();
}

function toggleNetLock() {
  netLocked = !netLocked;
  for (const id of ["netNameInput", "netFrequencyInput", "netBandInput", "netRadioModeInput"]) {
    document.querySelector(`#${id}`).readOnly = netLocked;
  }
  lockNetButton.textContent = netLocked ? "Change setup" : "Lock frequency";
  netPanel.classList.toggle("locked", netLocked);
  netLockNote.textContent = netLocked
    ? `Frequency ${document.querySelector("#netFrequencyInput").value || "not set"} is locked for new check-ins.`
    : "Set the shared station details, then lock them for rapid entries.";
}

function formatTimestamp(timestamp) {
  const value = new Date(timestamp);
  const date = new Intl.DateTimeFormat(undefined, {
    month: "short", day: "numeric", year: "numeric",
  }).format(value);
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit", minute: "2-digit",
  }).format(value);
  return { date, time };
}

function renderLogbook() {
  qsos.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  document.querySelector("#qsoCount").textContent = qsos.length;
  emptyState.hidden = qsos.length > 0;
  qsoList.innerHTML = qsos.map((qso) => {
    const timestamp = formatTimestamp(qso.occurredAt);
    const location = [qso.city, qso.province, qso.country].filter(Boolean).join(" · ");
    const technical = [qso.frequency, qso.band, qso.radioMode].filter(Boolean).join(" / ");
    return `
      <article class="qso-card" data-id="${escapeHtml(qso.id)}">
        <div class="qso-time"><strong>${escapeHtml(timestamp.time)}</strong><span>${escapeHtml(timestamp.date)}</span></div>
        <div class="qso-station">
          <div class="callsign-line">
            <strong>${escapeHtml(qso.callsign || "OPEN ENTRY")}</strong>
            ${qso.heardOnly ? '<span class="tag">HEARD</span>' : ""}
            ${qso.entryMode === "net" ? '<span class="tag net-tag">NET</span>' : ""}
          </div>
          <span>${escapeHtml(qso.name || location || "No operator details")}</span>
        </div>
        <div class="qso-meta">
          <span>${escapeHtml(qso.netName || location || "—")}</span>
          <span>${escapeHtml(technical || "No radio details")}</span>
        </div>
        <button class="delete-button" type="button" data-delete="${escapeHtml(qso.id)}" aria-label="Delete QSO">×</button>
      </article>
    `;
  }).join("");
}

async function loadQsos() {
  try {
    const response = await fetch("/api/qsos");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    qsos = result.records;
    renderLogbook();
  } catch (error) {
    setMessage(`Logbook unavailable: ${error.message}`, "error");
  }
}

async function deleteQso(id) {
  const response = await fetch(`/api/qsos/${encodeURIComponent(id)}`, { method: "DELETE" });
  if (!response.ok) {
    const result = await response.json();
    setMessage(result.error || "QSO could not be deleted.", "error");
    return;
  }
  qsos = qsos.filter((qso) => qso.id !== id);
  renderLogbook();
}

function adifField(name, value) {
  const text = String(value || "");
  return `<${name}:${new TextEncoder().encode(text).length}>${text}`;
}

function toAdif(qso) {
  const date = new Date(qso.occurredAt);
  const qsoDate = date.toISOString().slice(0, 10).replaceAll("-", "");
  const timeOn = date.toISOString().slice(11, 16).replace(":", "");
  const fields = [
    ["QSO_DATE", qsoDate],
    ["TIME_ON", timeOn],
    ["CALL", qso.callsign],
    ["NAME", qso.name],
    ["QTH", qso.city],
    ["STATE", qso.province],
    ["COUNTRY", qso.country],
    ["GRIDSQUARE", qso.gridLocator],
    ["FREQ", qso.frequency?.replace(/[^\d.]/g, "")],
    ["BAND", qso.band],
    ["MODE", qso.radioMode],
    ["RST_SENT", qso.rstSent],
    ["RST_RCVD", qso.rstReceived],
    ["COMMENT", qso.comments],
  ];
  return fields.filter(([, value]) => value).map(([name, value]) => adifField(name, value)).join(" ") + " <EOR>";
}

function exportAdif() {
  const content = `Checkin ADIF export\n<ADIF_VER:5>3.1.4 <PROGRAMID:7>Checkin <EOH>\n${qsos.map(toAdif).join("\n")}\n`;
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `checkin-${new Date().toISOString().slice(0, 10)}.adi`;
  anchor.click();
  URL.revokeObjectURL(url);
}

callsignInput.addEventListener("input", searchContacts);
callsignInput.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" && suggestionRecords.length) {
    event.preventDefault();
    suggestions.querySelector("button")?.focus();
  }
  if (event.key === "Escape") hideSuggestions();
});
form.addEventListener("submit", saveQso);
document.querySelector("#clearButton").addEventListener("click", () => {
  clearPersonFields();
  setMessage("");
});
lockNetButton.addEventListener("click", toggleNetLock);
document.querySelector("#exportButton").addEventListener("click", exportAdif);
themeButton.addEventListener("click", () => {
  setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
});
document.querySelectorAll(".segment").forEach((button) =>
  button.addEventListener("click", () => setMode(button.dataset.mode)),
);
qsoList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;
  const qso = qsos.find((entry) => entry.id === button.dataset.delete);
  const subject = qso?.callsign ? ` for ${qso.callsign}` : "";
  const confirmed = await confirmDestructiveAction({
    title: "Delete this log entry?",
    message: `The log entry${subject} will be permanently deleted. This cannot be undone.`,
    confirmLabel: "Delete log entry",
  });
  if (confirmed) deleteQso(button.dataset.delete);
});
document.addEventListener("click", (event) => {
  if (!suggestions.contains(event.target) && event.target !== callsignInput) hideSuggestions();
});

setCurrentTimestamp();
syncThemeControl();
loadQsos();
