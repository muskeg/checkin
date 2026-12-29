import { confirmDestructiveAction } from "./confirmation-dialog.js";
import { modeCategory, signalCategory, summarizeActivity } from "./activity.js";
import {
  filterQsos,
  formatRelativeTime,
  groupQsosByDate,
  localDayKey,
} from "./logbook.js";
import {
  detectMilestones,
  goalProgress,
  loadPreferences,
  normalizePreferences,
  resolvedTheme,
  savePreferences,
  variedSuccessMessage,
} from "./personalization.js";
import { initializeThemeControl, setFeedback, showUndoNotice } from "./ui.js";
import {
  dateTimeInputToIso,
  dateTimeInputValue,
  formatLocalAndUtc,
  signalReportDefaults,
} from "./logging.js";
import {
  initializeSharedNavigation,
  replaceFilterUrl,
  restoreViewPosition,
} from "./navigation.js";
import { recordPerformance, requestJson } from "./network.js";

const form = document.querySelector("#qsoForm");
const callsignInput = document.querySelector("#callsignInput");
const contactNoteLink = document.querySelector("#contactNoteLink");
const suggestions = document.querySelector("#suggestions");
const lookupStatus = document.querySelector("#lookupStatus");
const formMessage = document.querySelector("#formMessage");
const saveButton = document.querySelector("#saveButton");
const occurredAtInput = document.querySelector("#occurredAtInput");
const timestampZone = document.querySelector("#timestampZone");
const timeZonePreview = document.querySelector("#timeZonePreview");
const editTimestampZone = document.querySelector("#editTimestampZone");
const editTimeZonePreview = document.querySelector("#editTimeZonePreview");
const nowButton = document.querySelector("#nowButton");
const optionalDetails = document.querySelector("#optionalDetails");
const entryMode = document.querySelector("#entryMode");
const netPanel = document.querySelector("#netPanel");
const lockNetButton = document.querySelector("#lockNetButton");
const netLockNote = document.querySelector("#netLockNote");
const netSetup = document.querySelector("#netSetup");
const netSessionBanner = document.querySelector("#netSessionBanner");
const netSessionName = document.querySelector("#netSessionName");
const netSessionFrequency = document.querySelector("#netSessionFrequency");
const netSessionBand = document.querySelector("#netSessionBand");
const netSessionMode = document.querySelector("#netSessionMode");
const netSessionCount = document.querySelector("#netSessionCount");
const netSessionDuration = document.querySelector("#netSessionDuration");
const netSessionLatest = document.querySelector("#netSessionLatest");
const netSessionSummary = document.querySelector("#netSessionSummary");
const netSummaryName = document.querySelector("#netSummaryName");
const netSummaryDetails = document.querySelector("#netSummaryDetails");
const netSessionIdValue = document.querySelector("#netSessionIdValue");
const endNetSessionButton = document.querySelector("#endNetSessionButton");
const pauseNetSessionButton = document.querySelector("#pauseNetSessionButton");
const changeNetContextButton = document.querySelector("#changeNetContextButton");
const viewNetSessionButton = document.querySelector("#viewNetSessionButton");
const viewNetSessionMenuButton = document.querySelector("#viewNetSessionButtonMenu");
const netSessionState = document.querySelector("#netSessionState");
const netContextDialog = document.querySelector("#netContextDialog");
const netContextForm = document.querySelector("#netContextForm");
const netContextStatus = document.querySelector("#netContextStatus");
const modeDescription = document.querySelector("#modeDescription");
const qsoList = document.querySelector("#qsoList");
const emptyState = document.querySelector("#emptyState");
const themeButton = document.querySelector("#themeButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
const saveConfirmation = document.querySelector("#saveConfirmation");
const creationSummary = document.querySelector("#creationSummary");
const confirmationIcon = document.querySelector("#confirmationIcon");
const creationTitle = document.querySelector("#creationTitle");
const creationDetails = document.querySelector("#creationDetails");
const confirmationMilestone = document.querySelector("#confirmationMilestone");
const addNoteButton = document.querySelector("#addNoteButton");
const undoCreationButton = document.querySelector("#undoCreationButton");
const quickNoteForm = document.querySelector("#quickNoteForm");
const quickNoteInput = document.querySelector("#quickNoteInput");
const quickNoteSubmit = quickNoteForm.querySelector('button[type="submit"]');
const todayContactCount = document.querySelector("#todayContactCount");
const todayContactHint = document.querySelector("#todayContactHint");
const latestContact = document.querySelector("#latestContact");
const latestContactHint = document.querySelector("#latestContactHint");
const activeBands = document.querySelector("#activeBands");
const activeBandsHint = document.querySelector("#activeBandsHint");
const reachCount = document.querySelector("#reachCount");
const reachHint = document.querySelector("#reachHint");
const logbookSearch = document.querySelector("#logbookSearch");
const bandFilter = document.querySelector("#bandFilter");
const modeFilter = document.querySelector("#modeFilter");
const sessionFilter = document.querySelector("#sessionFilter");
const filterStatus = document.querySelector("#filterStatus");
const activeFilters = document.querySelector("#activeFilters");
const clearFiltersButton = document.querySelector("#clearFilters");
const filterEmptyState = document.querySelector("#filterEmptyState");
const qsoDialog = document.querySelector("#qsoDialog");
const qsoEditForm = document.querySelector("#qsoEditForm");
const qsoDialogStatus = document.querySelector("#qsoDialogStatus");
const saveQsoEditButton = document.querySelector("#saveQsoEdit");
const editChangeSummary = document.querySelector("#editChangeSummary");
const qsoEditHistory = document.querySelector("#qsoEditHistory");
const qsoEditHistoryList = document.querySelector("#qsoEditHistoryList");
const settingsDialog = document.querySelector("#settingsDialog");
const settingsForm = document.querySelector("#settingsForm");
const settingsStatus = document.querySelector("#settingsStatus");
const preferenceTheme = document.querySelector("#preferenceTheme");
const preferenceAnimations = document.querySelector("#preferenceAnimations");
const preferenceRewards = document.querySelector("#preferenceRewards");
const preferenceDailyGoal = document.querySelector("#preferenceDailyGoal");
const preferenceWeeklyGoal = document.querySelector("#preferenceWeeklyGoal");
const preferenceTimeZone = document.querySelector("#preferenceTimeZone");
const goalSummary = document.querySelector("#goalSummary");
const goalProgressList = document.querySelector("#goalProgress");
const quickLogJump = document.querySelector("#quickLogJump");
const downloadBackupButton = document.querySelector("#downloadBackupButton");
const restoreBackupInput = document.querySelector("#restoreBackupInput");
const dataSafetyStatus = document.querySelector("#dataSafetyStatus");
let lookupTimer;
let lookupController;
let suggestionRecords = [];
let selectedSuggestionIndex = -1;
let contactProvenance = "";
let isSaving = false;
let qsos = [];
let contacts = [];
let currentMode = "free";
let netLocked = false;
let netSessions = [];
let activeNetSession = null;
let editingNetSetup = false;
let sessionClock;
let latestCreatedQso = null;
let selectedQso = null;
let initialEditValues = {};
let preferences = loadPreferences();
const logbookFilters = {
  query: "",
  period: "",
  net: false,
  heard: false,
  session: "",
  band: "",
  mode: "",
};
const recentDefaultsKey = "checkin-recent-fields";
const recentFieldNames = ["frequency", "band", "radioMode", "power", "antenna"];
const autofillFields = ["name", "gridLocator", "city", "province", "country"];
const manuallyEditedFields = new Set();
const automaticallyFilledFields = new Set();
const pageParameters = new URLSearchParams(location.search);
logbookFilters.query = pageParameters.get("q") || "";
logbookFilters.period = pageParameters.get("period") || "";
logbookFilters.net = pageParameters.get("net") === "1";
logbookFilters.heard = pageParameters.get("heard") === "1";
logbookFilters.session = pageParameters.get("session") || "";
logbookFilters.band = pageParameters.get("band") || "";
logbookFilters.mode = pageParameters.get("mode") || "";
logbookSearch.value = logbookFilters.query;

initializeSharedNavigation();

const themeControl = initializeThemeControl({
  button: themeButton,
  meta: themeMeta,
  onChange: (nextPreferences) => {
    preferences = nextPreferences;
  },
  onError: (error) => {
    console.error("Theme preference could not be saved.", error);
    setFeedback(
      settingsStatus,
      "The theme changed, but could not be saved in this browser.",
      "error",
    );
  },
});

function applyLoggingDefaults({ clearMissing = false } = {}) {
  const previousZone = selectedTimeZone();
  let instant = null;
  if (occurredAtInput.value) {
    try {
      instant = dateTimeInputToIso(occurredAtInput.value, previousZone);
    } catch {
      instant = null;
    }

  }
  Object.entries(preferences.defaults).forEach(([name, value]) => {
    if (form.elements[name] && (value || clearMissing)) form.elements[name].value = value;
  });
  timestampZone.value = preferences.timeZone;
  timestampZone.dataset.previousZone = preferences.timeZone;
  if (instant && previousZone !== preferences.timeZone) {
    occurredAtInput.value = dateTimeInputValue(new Date(instant), preferences.timeZone);
  }
  updateTimeZonePreview();
  applyModeSignalDefaults();
}

function renderGoalProgress() {
  const progress = goalProgress(qsos, preferences.goals);
  goalSummary.hidden = progress.length === 0;
  goalProgressList.innerHTML = progress.map((goal) => `
    <article class="goal-progress-item">
      <div>
        <span>${escapeHtml(goal.label)}</span>
        <strong>${goal.count}<small> / ${goal.target}</small></strong>
      </div>
      <progress max="${goal.target}" value="${Math.min(goal.count, goal.target)}">${goal.percent}%</progress>
      <p>${goal.percent >= 100 ? "Goal reached" : `${goal.target - goal.count} to go`}</p>
    </article>
  `).join("");
}

function applyPreferences({ defaults = false, clearDefaults = false } = {}) {
  themeControl.setPreferences(preferences);
  document.documentElement.dataset.theme = resolvedTheme(preferences.theme);
  document.documentElement.dataset.animations =
    preferences.animationsEnabled ? "enabled" : "disabled";
  document.querySelectorAll("[data-stat]").forEach((card) => {
    card.hidden = preferences.statistics[card.dataset.stat] === false;
  });
  const visibleStats = Object.values(preferences.statistics).filter(Boolean).length;
  document.querySelector(".activity-grid").hidden = visibleStats === 0;
  if (defaults) applyLoggingDefaults({ clearMissing: clearDefaults });
  renderGoalProgress();
  themeControl.sync();
}

function motionBehavior() {
  return preferences.animationsEnabled &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
    ? "smooth"
    : "auto";
}

function populateSettings() {
  preferenceTheme.value = preferences.theme;
  preferenceAnimations.checked = preferences.animationsEnabled;
  preferenceRewards.checked = preferences.rewardsEnabled;
  preferenceDailyGoal.value = preferences.goals.daily;
  preferenceWeeklyGoal.value = preferences.goals.weekly;
  document.querySelector("#preferenceRstSent").value = preferences.defaults.rstSent;
  document.querySelector("#preferenceRstReceived").value = preferences.defaults.rstReceived;
  document.querySelector("#preferenceBand").value = preferences.defaults.band;
  document.querySelector("#preferenceRadioMode").value = preferences.defaults.radioMode;
  preferenceTimeZone.value = preferences.timeZone;
  document.querySelectorAll("[data-preference-stat]").forEach((input) => {
    input.checked = preferences.statistics[input.dataset.preferenceStat] !== false;
  });
  settingsStatus.textContent = "";
  settingsStatus.className = "settings-status";
}

function openSettings() {
  populateSettings();
  settingsDialog.showModal();
}

function selectedTimeZone(select = timestampZone) {
  return select.value === "utc" ? "utc" : "local";
}

function localDateTimeValue(date = new Date(), zone = selectedTimeZone()) {
  return dateTimeInputValue(date, zone);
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
  setFeedback(formMessage, text, tone);
  if (!text) {
    saveConfirmation.hidden = true;
    return;
  }
  creationTitle.textContent = tone === "error"
    ? "Action needs attention"
    : tone === "warning"
      ? "Saved with a warning"
      : "Logbook updated";
  creationDetails.textContent = "";
  confirmationIcon.textContent = tone === "error" || tone === "warning" ? "!" : "✓";
  confirmationMilestone.hidden = true;
  confirmationMilestone.textContent = "";
  addNoteButton.hidden = true;
  undoCreationButton.hidden = true;
  quickNoteForm.hidden = true;
  saveConfirmation.dataset.tone = tone;
  saveConfirmation.hidden = false;
}

function setCurrentTimestamp() {
  occurredAtInput.value = localDateTimeValue(new Date(), selectedTimeZone());
  updateTimeZonePreview();
}

function updateTimeZonePreview(input = occurredAtInput, output = timeZonePreview, zone = selectedTimeZone()) {
  try {
    const iso = dateTimeInputToIso(input.value, zone);
    const times = formatLocalAndUtc(iso);
    output.textContent = `Radio UTC ${times.utc} · Local ${times.local} ${times.localZone}`;
  } catch {
    output.textContent = `Radio UTC · Local time shown when a valid timestamp is entered`;
  }
}

function applyModeSignalDefaults() {
  const mode = currentMode === "net"
    ? document.querySelector("#netRadioModeInput").value
    : form.elements.radioMode.value;
  const defaults = signalReportDefaults(mode, preferences.defaults);
  ["rstSent", "rstReceived"].forEach((name) => {
    if (form.elements[name].dataset.userEdited === "true") return;
    form.elements[name].value = defaults[name];
  });
}

function resetContactProvenance() {
  contactProvenance = "";
  const provenance = document.querySelector("#lookupProvenance");
  provenance.textContent = "";
  provenance.hidden = true;
}

function readRecentDefaults() {
  try {
    const values = JSON.parse(localStorage.getItem(recentDefaultsKey) || "{}");
    if (!values || typeof values !== "object" || Array.isArray(values)) return;
    recentFieldNames.forEach((name) => {
      if (typeof values[name] === "string" && values[name].trim()) {
        form.elements[name].value = values[name];
      }
    });
  } catch (error) {
    console.warn("Recent form defaults could not be restored.", error);
  }
}

function rememberRecentDefaults() {
  const values = Object.fromEntries(recentFieldNames.map((name) => [name, form.elements[name].value]));
  try {
    localStorage.setItem(recentDefaultsKey, JSON.stringify(values));
  } catch (error) {
    console.warn("Recent form defaults could not be saved.", error);
  }
}

function hideSuggestions() {
  suggestions.hidden = true;
  callsignInput.setAttribute("aria-expanded", "false");
  callsignInput.removeAttribute("aria-activedescendant");
  suggestions.replaceChildren();
  selectedSuggestionIndex = -1;
}

function fillContact(record) {
  let preservedManualValue = false;
  autofillFields.forEach((name) => {
    const field = form.elements[name];
    const value = name === "country" ? record[name] || "Canada" : record[name] || "";
    if (manuallyEditedFields.has(name)) {
      preservedManualValue = true;
      return;
    }
    if (!field.value || automaticallyFilledFields.has(name)) {
      field.value = value;
      automaticallyFilledFields.add(name);
      field.dataset.provenance = record.source || "automatic";
    }
  });
  callsignInput.value = record.callsign || callsignInput.value.toUpperCase();
  const location = [record.city, record.province].filter(Boolean).join(", ");
  const source = record.source === "local" ? "Saved locally" : record.source;
  contactProvenance = `Filled from ${source}${preservedManualValue ? " · manual changes kept" : ""}`;
  lookupStatus.textContent = `${source}${location ? ` · ${location}` : ""}`;
  lookupStatus.title = location || "";
  const provenance = document.querySelector("#lookupProvenance");
  provenance.textContent = contactProvenance;
  provenance.hidden = false;
  if (record.personalNotes) {
    contactNoteLink.textContent = `Operator note: ${record.personalNotes}`;
    contactNoteLink.href = `/directory?callsign=${encodeURIComponent(record.callsign)}`;
    contactNoteLink.hidden = false;
  } else {
    contactNoteLink.hidden = true;
  }
  hideSuggestions();
  form.elements.rstSent.focus();
  form.elements.rstSent.select();
}

function renderSuggestions(records, warning) {
  suggestionRecords = records;
  selectedSuggestionIndex = -1;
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
    button.setAttribute("aria-selected", "false");
    button.dataset.index = index;
    button.id = `callsign-suggestion-${index}`;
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
  callsignInput.setAttribute("aria-expanded", "true");
}

function selectSuggestion(direction) {
  if (!suggestionRecords.length) return;
  const buttons = [...suggestions.querySelectorAll("button")];
  selectedSuggestionIndex = selectedSuggestionIndex < 0
    ? direction < 0 ? buttons.length - 1 : 0
    : (selectedSuggestionIndex + direction + buttons.length) % buttons.length;
  buttons.forEach((button, index) => {
    const selected = index === selectedSuggestionIndex;
    button.setAttribute("aria-selected", String(selected));
    button.classList.toggle("selected", selected);
  });
  callsignInput.setAttribute("aria-activedescendant", buttons[selectedSuggestionIndex].id);
  buttons[selectedSuggestionIndex].scrollIntoView({ block: "nearest" });
}

async function searchContacts() {
  suggestionRecords = [];
  hideSuggestions();
  autofillFields.forEach((name) => {
    if (!automaticallyFilledFields.has(name) || manuallyEditedFields.has(name)) return;
    form.elements[name].value = "";
    automaticallyFilledFields.delete(name);
    delete form.elements[name].dataset.provenance;
  });
  resetContactProvenance();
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
      const { result } = await requestJson(
        `/api/callsigns/suggest?q=${encodeURIComponent(query)}`,
        { signal: lookupController.signal },
        {
          name: "callsign-search",
          timeoutMs: 6000,
          onSlow: () => { lookupStatus.textContent = "Searching local and ISED records…"; },
        },
      );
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
  payload.occurredAt = dateTimeInputToIso(payload.occurredAt, selectedTimeZone());
  payload.manualFields = [...manuallyEditedFields];
  delete payload.timestampZone;
  if (currentMode === "net") {
    payload.netName = activeNetSession?.name || "";
    payload.frequency = activeNetSession?.frequency || "";
    payload.band = activeNetSession?.band || "";
    payload.radioMode = activeNetSession?.radioMode || "";
    payload.netSessionId = activeNetSession?.id || "";
  }
  return payload;
}

function clearPersonFields() {
  clearTimeout(lookupTimer);
  lookupController?.abort();
  suggestionRecords = [];
  for (const name of ["callsign", "name", "gridLocator", "city", "province", "country", "comments"]) {
    form.elements[name].value = "";
    delete form.elements[name].dataset.provenance;
  }
  manuallyEditedFields.clear();
  automaticallyFilledFields.clear();
  resetContactProvenance();
  form.elements.heardOnly.checked = false;
  lookupStatus.textContent = "";
  lookupStatus.title = "";
  contactNoteLink.hidden = true;
  hideSuggestions();
}

function prepareNextContact() {
  clearPersonFields();
  setCurrentTimestamp();
  optionalDetails.open = false;
  quickNoteForm.hidden = true;
  quickNoteInput.value = "";
  callsignInput.focus();
}

function showCreationSummary(qso, message, tone = "success", milestones = []) {
  latestCreatedQso = qso;
  const timestamp = formatTimestamp(qso.occurredAt);
  const technical = [qso.frequency, qso.band, qso.radioMode, qso.rstSent && qso.rstReceived
    ? `${qso.rstSent} / ${qso.rstReceived}`
    : qso.rstSent || qso.rstReceived].filter(Boolean).join(" · ");
  creationTitle.textContent = qso.callsign ? `${qso.callsign} logged` : "Open entry logged";
  const openEntry = qso.callsign
    ? ""
    : "No callsign was supplied; only the timestamp and entered details were saved.";
  creationDetails.textContent = [`${timestamp.utc} UTC`, technical, openEntry]
    .filter(Boolean).join(" · ");
  setFeedback(formMessage, message, tone);
  confirmationIcon.textContent = tone === "warning" ? "!" : "✓";
  addNoteButton.textContent = qso.comments ? "Add another note" : "Add a note";
  addNoteButton.hidden = false;
  undoCreationButton.hidden = latestCreatedQso?.id !== qso.id;
  const visibleMilestone = tone === "success" ? milestones[0] : null;
  confirmationMilestone.textContent = visibleMilestone
    ? `Milestone · ${visibleMilestone.title}${visibleMilestone.detail ? ` — ${visibleMilestone.detail}` : ""}`
    : "";
  confirmationMilestone.hidden = !visibleMilestone;
  saveConfirmation.dataset.tone = tone;
  saveConfirmation.hidden = false;
  creationSummary.classList.remove("entered");
  requestAnimationFrame(() => creationSummary.classList.add("entered"));
}

async function saveQso(event) {
  event.preventDefault();
  if (isSaving) return;
  if (!form.reportValidity()) return;
  if (currentMode === "net" && activeNetSession?.status !== "active") {
    setMessage(activeNetSession?.status === "paused"
      ? "Resume this Net session before logging check-ins."
      : "Start a Net session before logging check-ins.", "error");
    return;
  }

  isSaving = true;
  saveButton.disabled = true;
  saveButton.setAttribute("aria-busy", "true");
  const originalLabel = saveButton.firstElementChild.textContent;
  saveButton.firstElementChild.textContent = "Saving…";
  try {
    const { result } = await requestJson("/api/qsos", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payloadFromForm()),
    }, {
      name: "qso-save",
      slowAfterMs: 700,
      timeoutMs: 8000,
      onSlow: () => {
        saveButton.firstElementChild.textContent = "Still saving…";
      },
    });
    const milestones = preferences.rewardsEnabled
      ? detectMilestones(qsos, result.qso)
      : [];
    qsos.unshift(result.qso);
    latestCreatedQso = result.qso;
    rememberRecentDefaults();
    renderLogbook();
    const provenanceNote = contactProvenance
      ? ` ${contactProvenance}.`
      : result.contactSource
        ? ` Contact details were filled from ${result.contactSource}; manual values were kept.`
        : "";
    showCreationSummary(
      result.qso,
      result.warning || `${variedSuccessMessage(result.qso)}${provenanceNote}`,
      result.warning ? "warning" : "success",
      milestones,
    );
    prepareNextContact();
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    isSaving = false;
    saveButton.disabled = currentMode === "net" && activeNetSession?.status !== "active";
    saveButton.removeAttribute("aria-busy");
    saveButton.firstElementChild.textContent = originalLabel;
  }
}

function setMode(mode) {
  currentMode = mode;
  document.documentElement.dataset.entryMode = mode;
  entryMode.value = mode;
  netPanel.hidden = mode !== "net";
  document.querySelectorAll(".free-detail").forEach((field) => {
    field.hidden = mode === "net";
    field.querySelector("input").disabled = mode === "net";
  });
  document.querySelectorAll(".segment").forEach((button) =>
    {
      const active = button.dataset.mode === mode;
      button.classList.toggle("active", active);
      button.setAttribute("aria-pressed", String(active));
    },
  );
  modeDescription.textContent = mode === "net"
    ? "Lock shared station details, then log every station in the line."
    : "Open logging for any band or frequency.";
  saveButton.firstElementChild.textContent = mode === "net" ? "Log check-in" : "Log contact";
  saveButton.disabled = isSaving || (mode === "net" && activeNetSession?.status !== "active");
  applyModeSignalDefaults();
  renderNetSession();
  if (mode === "net" && !netSetup.hidden) document.querySelector("#netFrequencyInput").focus();
}

async function startNetSession() {
  const fields = ["netNameInput", "netFrequencyInput", "netBandInput", "netRadioModeInput"]
    .map((id) => document.querySelector(`#${id}`));
  if (fields.some((field) => !field.reportValidity())) {
    fields.find((field) => !field.checkValidity())?.focus();
    return;
  }

  lockNetButton.disabled = true;
  lockNetButton.textContent = "Starting…";
  try {
    const response = await fetch("/api/net-sessions", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: fields[0].value,
        frequency: fields[1].value,
        band: fields[2].value,
        radioMode: fields[3].value,
      }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Net session could not be started.");
    activeNetSession = result.session;
    editingNetSetup = false;
    netSessions.unshift(result.session);
    logbookFilters.session = "";
    setMode("net");
    renderLogbook();
    setMessage(`Net session started. ${result.session.frequency} stays fixed for this session.`, "success");
    callsignInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    lockNetButton.disabled = false;
    lockNetButton.textContent = "Start session";
  }
}

async function endNetSession({ changeContext = false } = {}) {
  if (!activeNetSession) return;
  const count = qsos.filter((qso) => qso.netSessionId === activeNetSession.id).length;
  const confirmed = await confirmDestructiveAction({
    title: changeContext ? "End session to change setup?" : "End this Net session?",
    message: changeContext
      ? `The ${count} existing check-in${count === 1 ? "" : "s"} will stay linked to the current session. The setup will then reopen for a new session.`
      : `The session will be closed with ${count} check-in${count === 1 ? "" : "s"}. Its summary and all logged context will be kept.`,
    confirmLabel: changeContext ? "End and edit setup" : "End session",
  });
  if (!confirmed) return;

  endNetSessionButton.disabled = true;
  changeNetContextButton.disabled = true;
  try {
    const response = await fetch(`/api/net-sessions/${encodeURIComponent(activeNetSession.id)}/end`, {
      method: "PATCH",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Net session could not be ended.");
    netSessions = netSessions.map((session) =>
      session.id === result.session.id ? result.session : session,
    );
    activeNetSession = null;
    netLocked = false;
    logbookFilters.session = "";
    renderLogbook();
    renderNetSession();
    if (changeContext) {
      editingNetSetup = true;
      renderNetSession();
      document.querySelector("#netFrequencyInput").focus();
    }
    setMessage(changeContext
      ? "Previous check-ins are preserved. Update the setup and start a new session."
      : "Net session closed. The final summary has been saved.", "success");
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    endNetSessionButton.disabled = false;
    changeNetContextButton.disabled = false;
  }
}

async function setNetSessionState(action) {
  if (!activeNetSession) return;
  pauseNetSessionButton.disabled = true;
  try {
    const { result } = await requestJson(
      `/api/net-sessions/${encodeURIComponent(activeNetSession.id)}/${action}`,
      { method: "PATCH" },
      { name: `net-${action}`, timeoutMs: 5000 },
    );
    activeNetSession = result.session;
    netSessions = netSessions.map((session) =>
      session.id === result.session.id ? result.session : session,
    );
    renderNetSession();
    setMessage(
      action === "pause"
        ? "Net session paused. No check-ins can be logged until it resumes."
        : "Net session resumed. The same station context is active.",
      "success",
    );
    if (action === "resume") callsignInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    pauseNetSessionButton.disabled = false;
  }
}

function formatSessionDuration(seconds) {
  const safeSeconds = Math.max(0, Math.floor(seconds));
  const hours = Math.floor(safeSeconds / 3600);
  const minutes = Math.floor((safeSeconds % 3600) / 60);
  const remainder = safeSeconds % 60;
  return `${hours ? `${String(hours).padStart(2, "0")}:` : ""}${String(minutes).padStart(2, "0")}:${String(remainder).padStart(2, "0")}`;
}

function renderNetSession() {
  clearInterval(sessionClock);
  netLocked = Boolean(activeNetSession);
  const latestEnded = netSessions.find((session) => session.status === "ended");
  netSessionIdValue.value = activeNetSession?.id || "";
  netSetup.hidden = netLocked ||
    (Boolean(latestEnded) && currentMode === "net" && !editingNetSetup);
  netSessionBanner.hidden = !netLocked;
  netPanel.classList.toggle("locked", netLocked);
  const canLogNet = activeNetSession?.status === "active";
  saveButton.disabled = isSaving || (currentMode === "net" && !canLogNet);

  if (netLocked) {
    const matching = qsos
      .filter((qso) => qso.netSessionId === activeNetSession.id)
      .sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
    netSessionName.textContent = activeNetSession.name;
    netSessionFrequency.textContent = activeNetSession.frequency;
    netSessionBand.textContent = activeNetSession.band;
    netSessionMode.textContent = activeNetSession.radioMode;
    netSessionState.textContent = activeNetSession.status === "paused"
      ? "NET SESSION PAUSED"
      : "NET SESSION ACTIVE";
    netSessionBanner.dataset.status = activeNetSession.status;
    pauseNetSessionButton.textContent = activeNetSession.status === "paused" ? "Resume" : "Pause";
    netSessionCount.textContent = matching.length;
    const latestContext = activeNetSession.contextEvents?.at(-1);
    netSessionLatest.textContent = latestContext?.type === "context-changed"
      ? `Setup changed ${formatTimestamp(latestContext.at).utc} UTC`
      : matching.length
        ? `${matching[0].callsign || "Open entry"} · ${formatTimestamp(matching[0].occurredAt).utc} UTC`
        : "Waiting for the first check-in";
    const updateClock = () => {
      netSessionDuration.textContent = formatSessionDuration(
        (Date.now() - Date.parse(activeNetSession.startedAt)) / 1000,
      );
    };
    updateClock();
    if (activeNetSession.status === "active") sessionClock = setInterval(updateClock, 1000);
    netSessionSummary.hidden = true;
    return;
  }

  netSessionSummary.hidden = !latestEnded || currentMode !== "net" || editingNetSetup;
  if (latestEnded) {
    const summary = latestEnded.summary || {};
    netSummaryName.textContent = latestEnded.name;
    netSummaryDetails.textContent = [
      `${summary.qsoCount || 0} check-in${summary.qsoCount === 1 ? "" : "s"}`,
      `${summary.stationCount || 0} station${summary.stationCount === 1 ? "" : "s"}`,
      formatSessionDuration(summary.durationSeconds || 0),
      [latestEnded.frequency, latestEnded.band, latestEnded.radioMode].filter(Boolean).join(" · "),
    ].filter(Boolean).join(" · ");
  }
}

function formatTimestamp(timestamp) {
  const value = new Date(timestamp);
  const times = formatLocalAndUtc(timestamp);
  const date = new Intl.DateTimeFormat(undefined, {
    month: "short", day: "numeric", year: "numeric",
  }).format(value);
  const time = new Intl.DateTimeFormat(undefined, {
    hour: "2-digit", minute: "2-digit",
  }).format(value);
  return { date, time, ...times };
}

function formatDateHeading(timestamp, now = new Date()) {
  const key = localDayKey(timestamp);
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  if (key === localDayKey(now)) return "Today";
  if (key === localDayKey(yesterday)) return "Yesterday";
  return new Intl.DateTimeFormat(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: new Date(timestamp).getFullYear() === now.getFullYear() ? undefined : "numeric",
  }).format(new Date(timestamp));
}

function renderActivity() {
  const activity = summarizeActivity(qsos);
  renderGoalProgress();
  todayContactCount.textContent = activity.todayCount;
  todayContactHint.textContent = activity.todayCount
    ? `${activity.todayCount === 1 ? "One new" : activity.todayCount + " new"} contact${activity.todayCount === 1 ? "" : "s"} on the air`
    : "Your first contact is ready to log";

  if (activity.latest) {
    const timestamp = formatTimestamp(activity.latest.occurredAt);
    latestContact.textContent = activity.latest.callsign || "Open entry";
    latestContactHint.textContent = `${timestamp.date} · ${timestamp.utc} UTC`;
  } else {
    latestContact.textContent = "—";
    latestContactHint.textContent = "No contacts yet";
  }

  activeBands.textContent = activity.bands.length ? activity.bands.join(" · ") : "—";
  activeBandsHint.textContent = activity.bands.length
    ? `${activity.bands.length} band${activity.bands.length === 1 ? "" : "s"} active today`
    : "Today’s frequencies will appear here";

  reachCount.textContent = activity.reach.length ? activity.reach.length : "—";
  reachHint.textContent = activity.reach.length
    ? activity.reach.slice(0, 3).join(" · ")
    : "Regions and countries logged today";
  reachHint.title = activity.reach.join(", ");
}

function qsoDetails(qso) {
  const values = [
    ["Report", [qso.rstSent, qso.rstReceived].filter(Boolean).join(" / ")],
    ["Frequency", qso.frequency],
    ["Power", qso.power],
    ["Antenna", qso.antenna],
    ["Locator", qso.gridLocator],
  ].filter(([, value]) => value);
  const technical = values.map(([label, value]) =>
    `<span><b>${escapeHtml(label)}</b>${escapeHtml(value)}</span>`,
  ).join("");
  const contact = contacts.find((entry) => entry.callsign === qso.callsign);
  const operatorNotes = contact?.personalNotes
    ? `<div class="qso-data-block qso-personal-note"><b>Personal operator note</b><p>${escapeHtml(contact.personalNotes)}</p></div>`
    : "";
  const provenance = Object.keys(qso.provenance || {});
  const sourceDetails = [
    provenance.length ? `ISED filled ${provenance.map((key) => key.replace(/([A-Z])/g, " $1").toLowerCase()).join(", ")}.` : "",
    qso.editedAt ? "This QSO has local edits." : "",
  ].filter(Boolean).join(" ");
  const exploreLinks = qso.callsign
    ? `<div class="qso-explore-links">
        <a href="/directory?callsign=${encodeURIComponent(qso.callsign)}">Operator history</a>
        <a href="/map?qso=${encodeURIComponent(qso.id)}">View on map</a>
      </div>`
    : "";
  return `
    <details class="qso-more">
      <summary>Notes & technical details</summary>
      <div class="qso-detail-content">
        <div class="qso-data-block">
          <b>Contact note</b>
          <p>${escapeHtml(qso.comments || "No notes for this contact.")}</p>
        </div>
        <div class="technical-details">
          <h4>Radio details</h4>
          ${technical || "<span>No technical details</span>"}
        </div>
        ${operatorNotes}
        ${sourceDetails ? `<p class="qso-data-origin">${escapeHtml(sourceDetails)}</p>` : ""}
        ${exploreLinks}
      </div>
    </details>
  `;
}

function renderQsoCard(qso) {
  const timestamp = formatTimestamp(qso.occurredAt);
  const relative = formatRelativeTime(qso.occurredAt);
  const location = [qso.city, qso.province, qso.country].filter(Boolean).join(" · ");
  const callsign = qso.callsign || "OPEN ENTRY";
  const report = [qso.rstSent, qso.rstReceived].filter(Boolean).join(" / ");
  const entryType = qso.entryMode === "net"
    ? "Net check-in"
    : qso.heardOnly
      ? "Heard only"
      : !qso.callsign
        ? "Open entry"
        : "Direct contact";
  const station = qso.name || qso.netName || "No station name";
  return `
    <article class="qso-card${latestCreatedQso?.id === qso.id ? " is-new" : ""}" data-id="${escapeHtml(qso.id)}">
      <div class="qso-card-main">
        <div class="qso-identity">
          <strong class="qso-callsign">${escapeHtml(callsign)}</strong>
          <div class="qso-time">
            <time datetime="${escapeHtml(qso.occurredAt)}">${escapeHtml(timestamp.utc)} UTC</time>
            <span>Local ${escapeHtml(timestamp.local)} ${escapeHtml(timestamp.localZone)} · ${escapeHtml(relative || timestamp.date)}</span>
          </div>
        </div>
        <div class="qso-signal-level">
          <div>
            ${qso.band ? `<span class="qso-band signal-${signalCategory(qso.band)}">${escapeHtml(qso.band.toUpperCase())}</span>` : '<span class="qso-band is-missing">No band</span>'}
            ${qso.radioMode ? `<span class="qso-mode mode-${modeCategory(qso.radioMode)}">${escapeHtml(qso.radioMode.toUpperCase())}</span>` : '<span class="qso-mode is-missing">No mode</span>'}
            ${report ? `<span class="qso-report">${escapeHtml(report)}</span>` : '<span class="qso-report is-missing">No report</span>'}
          </div>
          <span class="qso-entry-type">${escapeHtml(entryType)}</span>
        </div>
        <div class="qso-station-level">
          <strong>${escapeHtml(station)}</strong>
          <span>${escapeHtml(location || (qso.entryMode === "net" ? "Net station" : "No location"))}</span>
        </div>
        <div class="qso-card-actions">
          ${qso.callsign ? `
            <a class="qso-action-link" href="/directory?callsign=${encodeURIComponent(qso.callsign)}" aria-label="View ${escapeHtml(qso.callsign)} in directory">
              <iconify-icon icon="mdi:account-outline" aria-hidden="true"></iconify-icon>
            </a>
          ` : ""}
          <button class="qso-action-link" type="button" data-edit="${escapeHtml(qso.id)}" aria-label="View and edit QSO">
            <iconify-icon icon="mdi:pencil-outline" aria-hidden="true"></iconify-icon>
          </button>
          <button class="delete-button" type="button" data-delete="${escapeHtml(qso.id)}" aria-label="Delete QSO">×</button>
        </div>
      </div>
      ${qsoDetails(qso)}
    </article>
  `;
}

function updateFilterChoices() {
  const bands = [...new Set(qsos.map((qso) => qso.band?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const modes = [...new Set(qsos.map((qso) => qso.radioMode?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const selectedBand = logbookFilters.band;
  const selectedMode = logbookFilters.mode;
  const selectedSession = logbookFilters.session;
  const sessions = [...new Map(qsos
    .filter((qso) => qso.netSessionId)
    .map((qso) => [qso.netSessionId, qso]))
    .values()];
  bandFilter.innerHTML = '<option value="">All bands</option>' + bands.map((band) =>
    `<option value="${escapeHtml(band)}">${escapeHtml(band)}</option>`,
  ).join("");
  modeFilter.innerHTML = '<option value="">All modes</option>' + modes.map((mode) =>
    `<option value="${escapeHtml(mode)}">${escapeHtml(mode)}</option>`,
  ).join("");
  sessionFilter.innerHTML = '<option value="">All sessions</option>' + sessions.map((qso) =>
    `<option value="${escapeHtml(qso.netSessionId)}">${escapeHtml(qso.netName || qso.netSessionId)}</option>`,
  ).join("");
  bandFilter.value = selectedBand;
  modeFilter.value = selectedMode;
  sessionFilter.value = selectedSession;
}

function activeFilterEntries() {
  const entries = [];
  if (logbookFilters.query) entries.push(["query", `Search: ${logbookFilters.query}`]);
  if (logbookFilters.period === "today") entries.push(["period", "Today"]);
  if (logbookFilters.period === "week") entries.push(["period", "This week"]);
  if (logbookFilters.net) entries.push(["net", "Net"]);
  if (logbookFilters.heard) entries.push(["heard", "Heard"]);
  if (logbookFilters.session) entries.push(["session", "This Net session"]);
  if (logbookFilters.band) entries.push(["band", logbookFilters.band]);
  if (logbookFilters.mode) entries.push(["mode", logbookFilters.mode]);
  return entries;
}

function renderFilterState(visibleCount) {
  const entries = activeFilterEntries();
  activeFilters.innerHTML = entries.map(([key, label]) => `
    <button type="button" class="active-filter" data-remove-filter="${key}" aria-label="Remove ${escapeHtml(label)} filter">
      ${escapeHtml(label)} <span aria-hidden="true">×</span>
    </button>
  `).join("");
  clearFiltersButton.hidden = entries.length === 0;
  filterStatus.textContent = `${visibleCount} of ${qsos.length} contact${qsos.length === 1 ? "" : "s"} shown`;
  document.querySelectorAll("[data-period]").forEach((button) => {
    const active = logbookFilters.period === button.dataset.period;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  document.querySelectorAll("[data-filter]").forEach((button) => {
    const active = Boolean(logbookFilters[button.dataset.filter]);
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function renderLogbook() {
  const renderStartedAt = performance.now();
  qsos.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  renderActivity();
  document.querySelector("#qsoCount").textContent = qsos.length;
  updateFilterChoices();
  const visible = filterQsos(qsos, logbookFilters);
  qsoList.innerHTML = groupQsosByDate(visible).map((group) => `
    <section class="qso-day-group" aria-labelledby="qso-date-${group.key}">
      <div class="qso-date-heading">
        <h3 id="qso-date-${group.key}">${escapeHtml(formatDateHeading(group.qsos[0].occurredAt))}</h3>
        <span>${group.qsos.length} contact${group.qsos.length === 1 ? "" : "s"}</span>
      </div>
      ${group.qsos.map((qso) => renderQsoCard(qso)).join("")}
    </section>
  `).join("");
  renderFilterState(visible.length);
  replaceFilterUrl(logbookFilters, ["qso", "callsign", "settings"]);
  renderNetSession();
  emptyState.hidden = qsos.length > 0;
  filterEmptyState.hidden = qsos.length === 0 || visible.length > 0;
  recordPerformance("logbook-render", "ui", performance.now() - renderStartedAt);
}

async function loadQsos() {
  try {
    const { result } = await requestJson("/api/qsos", {}, {
      name: "qso-list",
      onSlow: () => setMessage("Loading the logbook. You can continue using quick log.", "loading"),
    });
    qsos = result.records;
    renderLogbook();
  } catch (error) {
    setMessage(`Logbook unavailable: ${error.message}`, "error");
  }
}

async function loadContacts() {
  try {
    const response = await fetch("/api/contacts");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    contacts = result.records;
    const requested = pageParameters.get("callsign");
    const contact = requested
      ? contacts.find((entry) => entry.callsign === requested.trim().toUpperCase())
      : null;
    if (contact) {
      fillContact({ ...contact, source: "local" });
    } else if (requested) {
      callsignInput.value = requested.trim().toUpperCase();
      callsignInput.focus();
    }
    renderLogbook();
  } catch (error) {
    console.warn("Operator notes could not be loaded.", error);
  }
}

async function loadNetSessions() {
  try {
    const response = await fetch("/api/net-sessions");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    netSessions = result.records;
    activeNetSession = netSessions.find((session) =>
      ["active", "paused"].includes(session.status),
    ) || null;
    if (activeNetSession) {
      document.querySelector("#netNameInput").value = activeNetSession.name;
      document.querySelector("#netFrequencyInput").value = activeNetSession.frequency;
      document.querySelector("#netBandInput").value = activeNetSession.band;
      document.querySelector("#netRadioModeInput").value = activeNetSession.radioMode;
      setMode("net");
    }
    renderNetSession();
  } catch (error) {
    setMessage(`Net sessions unavailable: ${error.message}`, "error");
  }
}

async function deleteQso(id) {
  const response = await fetch(`/api/qsos/${encodeURIComponent(id)}`, { method: "DELETE" });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "QSO could not be deleted.");
  qsos = qsos.filter((qso) => qso.id !== id);
  if (selectedQso?.id === id) {
    selectedQso = null;
    qsoDialog.close();
  }
  renderLogbook();
  showUndoNotice("Log entry deleted.", async () => {
    const undoResponse = await fetch(`/api/undo/${encodeURIComponent(result.undoToken)}`, {
      method: "POST",
    });
    const undoResult = await undoResponse.json();
    if (!undoResponse.ok) throw new Error(undoResult.error || "Entry could not be restored.");
    qsos = [...qsos, result.qso];
    renderLogbook();
    setMessage("Log entry restored.", "success");
  });
}

async function confirmDeleteQso(id) {
  const qso = qsos.find((entry) => entry.id === id);
  if (!qso) return;
  const subject = qso.callsign ? ` for ${qso.callsign}` : "";
  const confirmed = await confirmDestructiveAction({
    title: "Delete this log entry?",
    message: `This removes the log entry${subject} immediately. You will have 10 seconds to undo it.`,
    confirmLabel: "Delete log entry",
  });
  if (!confirmed) return;
  try {
    await deleteQso(id);
  } catch (error) {
    setMessage(error.message, "error");
  }
}

const editFieldLabels = {
  callsign: "Callsign",
  occurredAt: "Timestamp",
  name: "Operator",
  gridLocator: "Locator",
  city: "City",
  province: "Province / state",
  country: "Country",
  frequency: "Frequency",
  band: "Band",
  radioMode: "Mode",
  rstSent: "RST sent",
  rstReceived: "RST received",
  power: "Power",
  antenna: "Antenna",
  netName: "Net / event",
  entryMode: "Entry type",
  heardOnly: "Heard only",
  comments: "Comments",
};

function editValue(name) {
  if (name === "occurredAt") {
    try {
      return dateTimeInputToIso(
        qsoEditForm.elements[name].value,
        selectedTimeZone(editTimestampZone),
      );
    } catch {
      return qsoEditForm.elements[name].value;
    }
  }
  if (name === "heardOnly") return qsoEditForm.elements[name].checked;
  if (name === "callsign") return qsoEditForm.elements[name].value.trim().toUpperCase();
  return qsoEditForm.elements[name].value.trim();
}

function summarizeEditChanges() {
  const changes = Object.keys(editFieldLabels).flatMap((name) => {
    const before = initialEditValues[name] ?? "";
    const after = editValue(name);
    return before === after ? [] : [{ name, before, after }];
  });
  editChangeSummary.hidden = changes.length === 0;
  editChangeSummary.textContent = changes.length
    ? `Will update: ${changes.map((change) => editFieldLabels[change.name]).join(", ")}`
    : "";
  saveQsoEditButton.disabled = changes.length === 0;
  return changes;
}

function renderEditHistory(qso) {
  const entries = Array.isArray(qso.editHistory) ? qso.editHistory.slice().reverse() : [];
  qsoEditHistory.hidden = entries.length === 0;
  qsoEditHistoryList.innerHTML = entries.map((entry) => `
    <li>
      <strong>${escapeHtml(formatTimestamp(entry.changedAt).date)} · ${escapeHtml(formatTimestamp(entry.changedAt).local)}</strong>
      <span>${escapeHtml(entry.changes.map((change) => editFieldLabels[change.field] || change.field).join(", "))}</span>
    </li>
  `).join("");
}

function openQsoEditor(id) {
  const qso = qsos.find((entry) => entry.id === id);
  if (!qso) return;
  selectedQso = qso;
  qsoDialogStatus.textContent = "";
  qsoEditForm.reset();
  const values = Object.keys(Object.fromEntries(new FormData(qsoEditForm).entries()));
  values.forEach((name) => {
    if (name === "occurredAt") {
      editTimestampZone.value = preferences.timeZone;
      qsoEditForm.elements[name].value = localDateTimeValue(
        new Date(qso.occurredAt),
        selectedTimeZone(editTimestampZone),
      );
    } else if (name !== "id" && qso[name] !== undefined) {
      qsoEditForm.elements[name].value = qso[name];
    }
  });
  qsoEditForm.elements.id.value = qso.id;
  qsoEditForm.elements.heardOnly.checked = Boolean(qso.heardOnly);
  qsoEditForm.elements.entryMode.value = qso.entryMode || "free";
  document.querySelector("#qsoDialogTitle").textContent =
    qso.callsign ? `Edit ${qso.callsign}` : "Edit open entry";
  const contact = contacts.find((entry) => entry.callsign === qso.callsign);
  qsoDialogStatus.textContent = contact?.personalNotes
    ? `Operator note: ${contact.personalNotes}`
    : "";
  editTimestampZone.dataset.previousZone = selectedTimeZone(editTimestampZone);
  updateTimeZonePreview(
    qsoEditForm.elements.occurredAt,
    editTimeZonePreview,
    selectedTimeZone(editTimestampZone),
  );
  initialEditValues = Object.fromEntries(
    Object.keys(editFieldLabels).map((name) => [name, editValue(name)]),
  );
  renderEditHistory(qso);
  summarizeEditChanges();
  saveQsoEditButton.firstElementChild.textContent = "Save changes";
  qsoDialog.showModal();
  qsoEditForm.elements.callsign.focus();
}

async function updateQso(event) {
  event.preventDefault();
  if (saveQsoEditButton.disabled || !selectedQso || !qsoEditForm.reportValidity()) return;
  const payload = Object.fromEntries(new FormData(qsoEditForm).entries());
  delete payload.id;
  payload.occurredAt = dateTimeInputToIso(
    payload.occurredAt,
    selectedTimeZone(editTimestampZone),
  );
  delete payload.timestampZone;
  payload.callsign = payload.callsign.trim().toUpperCase();
  payload.heardOnly = qsoEditForm.elements.heardOnly.checked;
  saveQsoEditButton.disabled = true;
  saveQsoEditButton.firstElementChild.textContent = "Saving…";
  qsoDialogStatus.textContent = "";
  try {
    const response = await fetch(`/api/qsos/${encodeURIComponent(selectedQso.id)}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "QSO could not be updated.");
    selectedQso = result.qso;
    qsos = qsos.map((qso) => qso.id === result.qso.id ? result.qso : qso);
    renderLogbook();
    qsoDialog.close();
    setMessage(result.warning || "Changes saved to this log entry.", result.warning ? "warning" : "success");
  } catch (error) {
    setFeedback(qsoDialogStatus, error.message, "error");
    saveQsoEditButton.firstElementChild.textContent = "Save changes";
  } finally {
    saveQsoEditButton.disabled = false;
  }
}

function clearLogbookFilters() {
  Object.assign(logbookFilters, {
    query: "",
    period: "",
    net: false,
    heard: false,
    session: "",
    band: "",
    mode: "",
  });
  logbookSearch.value = "";
  bandFilter.value = "";
  modeFilter.value = "";
  sessionFilter.value = "";
  renderLogbook();
}

async function saveQuickNote(event) {
  event.preventDefault();
  if (quickNoteSubmit.disabled || !latestCreatedQso) return;
  const note = quickNoteInput.value.trim();
  if (!note) {
    quickNoteInput.focus();
    return;
  }

  quickNoteSubmit.disabled = true;
  quickNoteSubmit.firstElementChild.textContent = "Saving…";
  try {
    const comments = [latestCreatedQso.comments, note].filter(Boolean).join("\n");
    const response = await fetch(`/api/qsos/${encodeURIComponent(latestCreatedQso.id)}/comments`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ comments }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Note could not be saved.");
    latestCreatedQso = result.qso;
    qsos = qsos.map((qso) => qso.id === result.qso.id ? result.qso : qso);
    renderLogbook();
    showCreationSummary(result.qso, "Note added to the contact.", "success");
    quickNoteForm.hidden = true;
    quickNoteInput.value = "";
    callsignInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    quickNoteSubmit.disabled = false;
    quickNoteSubmit.firstElementChild.textContent = "Save note";
  }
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

function exportAdif(records = qsos, filename = `checkin-${new Date().toISOString().slice(0, 10)}.adi`) {
  const content = `Checkin ADIF export\n<ADIF_VER:5>3.1.4 <PROGRAMID:7>Checkin <EOH>\n${records.map(toAdif).join("\n")}\n`;
  const url = URL.createObjectURL(new Blob([content], { type: "text/plain" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

function endedNetSessionSummary(session) {
  const summary = session.summary || {};
  return [
    session.name,
    `${summary.qsoCount || 0} check-ins`,
    `${summary.stationCount || 0} stations`,
    `${formatSessionDuration(summary.durationSeconds || 0)}`,
    [session.frequency, session.band, session.radioMode].filter(Boolean).join(" / "),
  ].filter(Boolean).join(" — ");
}

async function downloadBackup() {
  downloadBackupButton.disabled = true;
  setFeedback(dataSafetyStatus, "Preparing backup…", "loading", { busy: true });
  try {
    const response = await fetch("/api/backup");
    const backup = await response.json();
    if (!response.ok) throw new Error(backup.error || "Backup could not be created.");
    const url = URL.createObjectURL(new Blob([JSON.stringify(backup, null, 2)], {
      type: "application/json",
    }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `checkin-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    setFeedback(
      dataSafetyStatus,
      `${backup.data.qsos.length} QSO${backup.data.qsos.length === 1 ? "" : "s"} backed up.`,
      "success",
    );
  } catch (error) {
    setFeedback(dataSafetyStatus, error.message, "error");
  } finally {
    downloadBackupButton.disabled = false;
  }
}

async function restoreBackup(file) {
  if (!file) return;
  try {
    const backup = JSON.parse(await file.text());
    const incomingQsos = backup?.data?.qsos;
    const incomingContacts = backup?.data?.contacts;
    const incomingSessions = backup?.data?.netSessions;
    if (
      backup?.format !== "checkin-backup" ||
      !Array.isArray(incomingQsos) ||
      !Array.isArray(incomingContacts) ||
      !Array.isArray(incomingSessions)
    ) {
      throw new TypeError("Choose a valid Checkin backup file.");
    }
    const confirmed = await confirmDestructiveAction({
      title: "Replace this server's logbook?",
      message:
        `The current ${qsos.length} QSO${qsos.length === 1 ? "" : "s"} will be replaced by ` +
        `${incomingQsos.length} QSO${incomingQsos.length === 1 ? "" : "s"}, ` +
        `${incomingContacts.length} operator${incomingContacts.length === 1 ? "" : "s"} and ` +
        `${incomingSessions.length} Net session${incomingSessions.length === 1 ? "" : "s"}. ` +
        "Download a backup first if the current data matters.",
      confirmLabel: "Restore backup",
    });
    if (!confirmed) return;
    setFeedback(dataSafetyStatus, "Restoring backup…", "loading", { busy: true });
    const response = await fetch("/api/restore", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(backup),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Backup could not be restored.");
    qsos = incomingQsos;
    contacts = incomingContacts;
    netSessions = incomingSessions;
    activeNetSession = netSessions.find((session) =>
      ["active", "paused"].includes(session.status),
    ) || null;
    renderLogbook();
    setFeedback(
      dataSafetyStatus,
      `Restored ${result.qsoCount} QSO${result.qsoCount === 1 ? "" : "s"}.`,
      "success",
    );
    setMessage("Backup restored successfully.", "success");
  } catch (error) {
    setFeedback(dataSafetyStatus, error.message, "error");
  } finally {
    restoreBackupInput.value = "";
  }
}

callsignInput.addEventListener("input", searchContacts);
callsignInput.addEventListener("keydown", (event) => {
  if (event.isComposing) return;
  if (event.ctrlKey && event.key === "Enter") {
    event.preventDefault();
    form.requestSubmit(saveButton);
    return;
  }
  if ((event.key === "ArrowDown" || event.key === "ArrowUp") && suggestionRecords.length) {
    event.preventDefault();
    selectSuggestion(event.key === "ArrowDown" ? 1 : -1);
    return;
  }
  if (event.key === "Escape") hideSuggestions();
  if (event.key === "Enter") {
    event.preventDefault();
    if (suggestionRecords.length) fillContact(
      suggestionRecords[selectedSuggestionIndex < 0 ? 0 : selectedSuggestionIndex],
    );
  }
});
suggestions.addEventListener("keydown", (event) => {
  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    event.preventDefault();
    selectSuggestion(event.key === "ArrowDown" ? 1 : -1);
    suggestions.querySelectorAll("button")[selectedSuggestionIndex]?.focus();
  } else if (event.key === "Escape") {
    event.preventDefault();
    hideSuggestions();
    callsignInput.focus();
  }
});
form.addEventListener("keydown", (event) => {
  if (event.ctrlKey && event.key === "Enter" && event.target !== callsignInput) {
    event.preventDefault();
    form.requestSubmit(saveButton);
  }
});
form.addEventListener("submit", saveQso);
document.querySelector("#clearButton").addEventListener("click", () => {
  clearPersonFields();
  setMessage("");
  callsignInput.focus();
});
nowButton.addEventListener("click", () => {
  setCurrentTimestamp();
  occurredAtInput.focus();
});
timestampZone.addEventListener("change", () => {
  const previousZone = timestampZone.dataset.previousZone || preferences.timeZone;
  try {
    const instant = dateTimeInputToIso(occurredAtInput.value, previousZone);
    occurredAtInput.value = dateTimeInputValue(new Date(instant), selectedTimeZone());
  } catch {
    setCurrentTimestamp();
  }
  timestampZone.dataset.previousZone = selectedTimeZone();
  updateTimeZonePreview();
});
occurredAtInput.addEventListener("input", () => updateTimeZonePreview());
addNoteButton.addEventListener("click", () => {
  quickNoteForm.hidden = false;
  quickNoteInput.focus();
});
document.querySelector("#cancelNoteButton").addEventListener("click", () => {
  quickNoteForm.hidden = true;
  quickNoteInput.value = "";
  addNoteButton.focus();
});
quickNoteForm.addEventListener("submit", saveQuickNote);
lockNetButton.addEventListener("click", startNetSession);
endNetSessionButton.addEventListener("click", () => endNetSession());
pauseNetSessionButton.addEventListener("click", () =>
  setNetSessionState(activeNetSession?.status === "paused" ? "resume" : "pause"));
changeNetContextButton.addEventListener("click", () => {
  if (!activeNetSession) return;
  netContextForm.elements.frequency.value = activeNetSession.frequency;
  netContextForm.elements.band.value = activeNetSession.band;
  netContextForm.elements.radioMode.value = activeNetSession.radioMode;
  setFeedback(netContextStatus, "", "");
  netContextDialog.showModal();
});
function filterCurrentNetSession() {
  if (!activeNetSession) return;
  logbookFilters.session = logbookFilters.session ? "" : activeNetSession.id;
  renderLogbook();
  document.querySelector(".logbook").scrollIntoView({
    behavior: motionBehavior(),
    block: "start",
  });
}
viewNetSessionButton.addEventListener("click", filterCurrentNetSession);
viewNetSessionMenuButton.addEventListener("click", filterCurrentNetSession);
document.querySelector("#closeNetContextDialog").addEventListener("click", () => netContextDialog.close());
document.querySelector("#cancelNetContextButton").addEventListener("click", () => netContextDialog.close());
netContextForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (!activeNetSession || !netContextForm.reportValidity()) return;
  const submit = netContextForm.querySelector('button[type="submit"]');
  submit.disabled = true;
  setFeedback(netContextStatus, "Saving setup event…", "loading", { busy: true });
  try {
    const { result } = await requestJson(
      `/api/net-sessions/${encodeURIComponent(activeNetSession.id)}/context`,
      {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(netContextForm))),
      },
      { name: "net-context" },
    );
    activeNetSession = result.session;
    netSessions = netSessions.map((session) =>
      session.id === result.session.id ? result.session : session,
    );
    renderNetSession();
    netContextDialog.close();
    setMessage("Setup change recorded. Earlier check-ins keep their original context.", "success");
    callsignInput.focus();
  } catch (error) {
    setFeedback(netContextStatus, error.message, "error");
  } finally {
    submit.disabled = false;
  }
});
document.querySelector("#startAnotherNetButton").addEventListener("click", () => {
  editingNetSetup = true;
  netSessionSummary.hidden = true;
  netSetup.hidden = false;
  document.querySelector("#netNameInput").focus();
});
document.querySelector("#exportButton").addEventListener("click", () => exportAdif());
document.querySelector("#settingsExportButton").addEventListener("click", () => exportAdif());
document.querySelector("#copyNetSummaryButton").addEventListener("click", async () => {
  const session = netSessions.find((record) => record.status === "ended");
  if (!session) return;
  try {
    await navigator.clipboard.writeText(endedNetSessionSummary(session));
    setMessage("Session summary copied.", "success");
  } catch (error) {
    setMessage(`The summary could not be copied: ${error.message}`, "error");
  }
});
document.querySelector("#exportNetSessionButton").addEventListener("click", () => {
  const session = netSessions.find((record) => record.status === "ended");
  if (!session) return;
  const records = qsos.filter((qso) => qso.netSessionId === session.id);
  exportAdif(records, `checkin-net-${session.startedAt.slice(0, 10)}.adi`);
});
downloadBackupButton.addEventListener("click", downloadBackup);
restoreBackupInput.addEventListener("change", () => restoreBackup(restoreBackupInput.files[0]));
function focusQuickLog() {
  callsignInput.scrollIntoView({ behavior: motionBehavior(), block: "center" });
  callsignInput.focus({ preventScroll: true });
}
quickLogJump.addEventListener("click", focusQuickLog);
document.querySelector("#emptyLogButton").addEventListener("click", focusQuickLog);
document.querySelector("#openSettingsButton").addEventListener("click", openSettings);
document.querySelector("#customizeGoalsButton").addEventListener("click", openSettings);
document.querySelector("#closeSettingsButton").addEventListener("click", () => settingsDialog.close());
document.querySelector("#cancelSettingsButton").addEventListener("click", () => settingsDialog.close());
settingsDialog.addEventListener("click", (event) => {
  if (event.target === settingsDialog) settingsDialog.close();
});
settingsForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!settingsForm.reportValidity()) return;
  const draft = normalizePreferences({
    theme: preferenceTheme.value,
    rewardsEnabled: preferenceRewards.checked,
    animationsEnabled: preferenceAnimations.checked,
    statistics: Object.fromEntries(
      [...document.querySelectorAll("[data-preference-stat]")].map((input) =>
        [input.dataset.preferenceStat, input.checked]),
    ),
    defaults: {
      rstSent: document.querySelector("#preferenceRstSent").value,
      rstReceived: document.querySelector("#preferenceRstReceived").value,
      band: document.querySelector("#preferenceBand").value,
      radioMode: document.querySelector("#preferenceRadioMode").value,
    },
    timeZone: preferenceTimeZone.value,
    goals: {
      daily: preferenceDailyGoal.value,
      weekly: preferenceWeeklyGoal.value,
    },
  });
  try {
    preferences = savePreferences(draft);
    ["rstSent", "rstReceived"].forEach((name) => {
      delete form.elements[name].dataset.userEdited;
    });
    applyPreferences({ defaults: true, clearDefaults: true });
    if (!preferences.rewardsEnabled) confirmationMilestone.hidden = true;
    setFeedback(settingsStatus, "Settings saved.", "success");
  } catch (error) {
    console.error("Checkin preferences could not be saved.", error);
    setFeedback(settingsStatus, "Settings could not be saved in this browser.", "error");
  }
});
document.querySelectorAll(".segment").forEach((button) =>
  button.addEventListener("click", () => setMode(button.dataset.mode)),
);
qsoList.addEventListener("click", async (event) => {
  const editButton = event.target.closest("[data-edit]");
  if (editButton) {
    openQsoEditor(editButton.dataset.edit);
    return;
  }
  const deleteButton = event.target.closest("[data-delete]");
  if (deleteButton) await confirmDeleteQso(deleteButton.dataset.delete);
});
logbookSearch.addEventListener("input", () => {
  logbookFilters.query = logbookSearch.value.trim();
  renderLogbook();
});
document.querySelectorAll("[data-period]").forEach((button) => {
  button.addEventListener("click", () => {
    logbookFilters.period = logbookFilters.period === button.dataset.period
      ? ""
      : button.dataset.period;
    renderLogbook();
  });
});
document.querySelectorAll("[data-filter]").forEach((button) => {
  button.addEventListener("click", () => {
    const key = button.dataset.filter;
    logbookFilters[key] = !logbookFilters[key];
    renderLogbook();
  });
});
bandFilter.addEventListener("change", () => {
  logbookFilters.band = bandFilter.value;
  renderLogbook();
});
modeFilter.addEventListener("change", () => {
  logbookFilters.mode = modeFilter.value;
  renderLogbook();
});
sessionFilter.addEventListener("change", () => {
  logbookFilters.session = sessionFilter.value;
  renderLogbook();
});
activeFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-filter]");
  if (!button) return;
  const key = button.dataset.removeFilter;
  if (key === "query") {
    logbookFilters.query = "";
    logbookSearch.value = "";
  } else if (key === "period") {
    logbookFilters.period = "";
  } else if (key === "net" || key === "heard") {
    logbookFilters[key] = false;
  } else if (key === "session") {
    logbookFilters.session = "";
    sessionFilter.value = "";
  } else if (key === "band") {
    logbookFilters.band = "";
    bandFilter.value = "";
  } else if (key === "mode") {
    logbookFilters.mode = "";
    modeFilter.value = "";
  }
  renderLogbook();
});
clearFiltersButton.addEventListener("click", clearLogbookFilters);
document.querySelector("#emptyFilterButton").addEventListener("click", clearLogbookFilters);
qsoEditForm.addEventListener("submit", updateQso);
qsoEditForm.addEventListener("input", () => {
  if (qsoDialogStatus.textContent) qsoDialogStatus.textContent = "";
  saveQsoEditButton.firstElementChild.textContent = "Save changes";
  summarizeEditChanges();
});
qsoEditForm.elements.occurredAt.addEventListener("input", () => updateTimeZonePreview(
  qsoEditForm.elements.occurredAt,
  editTimeZonePreview,
  selectedTimeZone(editTimestampZone),
));
editTimestampZone.addEventListener("change", () => {
  const previousZone = editTimestampZone.dataset.previousZone || preferences.timeZone;
  try {
    const instant = dateTimeInputToIso(qsoEditForm.elements.occurredAt.value, previousZone);
    qsoEditForm.elements.occurredAt.value = dateTimeInputValue(
      new Date(instant),
      selectedTimeZone(editTimestampZone),
    );
  } catch {
    qsoEditForm.elements.occurredAt.value = dateTimeInputValue(
      new Date(selectedQso.occurredAt),
      selectedTimeZone(editTimestampZone),
    );
  }
  editTimestampZone.dataset.previousZone = selectedTimeZone(editTimestampZone);
  updateTimeZonePreview(
    qsoEditForm.elements.occurredAt,
    editTimeZonePreview,
    selectedTimeZone(editTimestampZone),
  );
  summarizeEditChanges();
});
autofillFields.forEach((name) => {
  form.elements[name].addEventListener("input", () => {
    manuallyEditedFields.add(name);
    automaticallyFilledFields.delete(name);
  });
});
["rstSent", "rstReceived"].forEach((name) => {
  form.elements[name].addEventListener("input", () => {
    form.elements[name].dataset.userEdited = "true";
  });
});
form.elements.radioMode.addEventListener("change", applyModeSignalDefaults);
document.querySelector("#netRadioModeInput").addEventListener("change", applyModeSignalDefaults);
document.querySelector("#closeQsoDialog").addEventListener("click", () => qsoDialog.close());
document.querySelector("#cancelQsoEdit").addEventListener("click", () => qsoDialog.close());
document.querySelector("#deleteQsoButton").addEventListener("click", () => {
  if (selectedQso) confirmDeleteQso(selectedQso.id);
});
undoCreationButton.addEventListener("click", async () => {
  if (!latestCreatedQso || undoCreationButton.disabled) return;
  undoCreationButton.disabled = true;
  undoCreationButton.textContent = "Undoing…";
  try {
    const response = await fetch(
      `/api/qsos/${encodeURIComponent(latestCreatedQso.id)}/undo-creation`,
      { method: "POST" },
    );
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "The new entry could not be removed.");
    qsos = qsos.filter((qso) => qso.id !== latestCreatedQso.id);
    latestCreatedQso = null;
    renderLogbook();
    setMessage("Latest entry removed. Your previous logbook is unchanged.", "success");
    callsignInput.focus();
  } catch (error) {
    setMessage(error.message, "error");
  } finally {
    undoCreationButton.disabled = false;
    undoCreationButton.textContent = "Undo";
  }
});
qsoDialog.addEventListener("click", (event) => {
  if (event.target === qsoDialog) qsoDialog.close();
});
document.addEventListener("click", (event) => {
  if (!suggestions.contains(event.target) && event.target !== callsignInput) hideSuggestions();
});

function updateQuickLogShortcut() {
  const bounds = callsignInput.getBoundingClientRect();
  quickLogJump.hidden = bounds.bottom >= 0 && bounds.top <= window.innerHeight;
}

window.addEventListener("scroll", updateQuickLogShortcut, { passive: true });
window.addEventListener("resize", updateQuickLogShortcut);
applyPreferences({ defaults: true });
setCurrentTimestamp();
readRecentDefaults();
applyModeSignalDefaults();
timestampZone.dataset.previousZone = selectedTimeZone();
editTimestampZone.dataset.previousZone = selectedTimeZone(editTimestampZone);
callsignInput.focus({ preventScroll: true });
updateQuickLogShortcut();
loadQsos().then(async () => {
  await Promise.all([loadContacts(), loadNetSessions()]);
  restoreViewPosition();
  const requestedQso = pageParameters.get("qso");
  if (requestedQso) openQsoEditor(requestedQso);
  if (pageParameters.has("settings")) openSettings();
  if (pageParameters.has("export")) {
    exportAdif();
    pageParameters.delete("export");
    history.replaceState(null, "", `${location.pathname}${pageParameters.size ? `?${pageParameters}` : ""}`);
  }
});
