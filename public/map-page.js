import {
  chooseInitialMapView,
  filterMapQsos,
  focusMapQso,
  maidenheadToCoordinates,
  renderLocationMap,
} from "./map.js";
import {
  activeFilterLabels,
  initializeSharedNavigation,
  restoreViewPosition,
} from "./navigation.js";
import { initializeThemeControl } from "./ui.js";
import { requestJson } from "./network.js";

const LOCAL_STATION_KEY = "checkin-local-station-locator";
const themeButton = document.querySelector("#themeButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
const locationMap = document.querySelector("#locationMap");
const mapStatus = document.querySelector("#mapStatus");
const mapError = document.querySelector("#mapError");
const mapEmpty = document.querySelector("#mapEmpty");
const mapContext = document.querySelector("#mapContext");
const activeFilters = document.querySelector("#mapActiveFilters");
const search = document.querySelector("#mapSearch");
const period = document.querySelector("#mapPeriod");
const sessionField = document.querySelector("#mapSessionField");
const session = document.querySelector("#mapSession");
const band = document.querySelector("#mapBand");
const mode = document.querySelector("#mapMode");
const entryType = document.querySelector("#mapEntryType");
const unplacedList = document.querySelector("#unplacedList");
const mapContactList = document.querySelector("#mapContactList");
const mapContactStatus = document.querySelector("#mapContactStatus");
const localStationForm = document.querySelector("#localStationForm");
const localStationLocator = document.querySelector("#localStationLocator");
const localStationHelp = document.querySelector("#localStationHelp");
const clearLocalStation = document.querySelector("#clearLocalStation");
const parameters = new URLSearchParams(location.search);
let qsos = [];
let netSessions = [];
const hasExplicitView = parameters.has("view");
let currentView = parameters.get("view") || "history";
let localLocator = localStorage.getItem(LOCAL_STATION_KEY) || "";
let renderTimer;

if (!["today", "session", "history"].includes(currentView)) currentView = "history";

const filters = {
  query: parameters.get("callsign") || "",
  period: parameters.get("period") || "",
  session: parameters.get("session") || "",
  band: parameters.get("band") || "",
  mode: parameters.get("mode") || "",
  entryType: parameters.get("entryType") || "",
  net: false,
  heard: false,
};

initializeThemeControl({ button: themeButton, meta: themeMeta });
initializeSharedNavigation();

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function syncFilterControls() {
  search.value = filters.query;
  period.value = filters.period;
  session.value = filters.session;
  band.value = filters.band;
  mode.value = filters.mode;
  entryType.value = filters.entryType;
  document.querySelectorAll("[data-map-view]").forEach((button) => {
    const active = button.dataset.mapView === currentView;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
  sessionField.hidden = currentView !== "session";
  period.closest("label").hidden = currentView !== "history";
}

function updateChoices() {
  const bands = [...new Set(qsos.map((qso) => qso.band?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const modes = [...new Set(qsos.map((qso) => qso.radioMode?.trim()).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b));
  const sessionRecords = new Map(netSessions.map((record) => [record.id, {
    netSessionId: record.id,
    netName: record.name,
  }]));
  for (const qso of qsos) {
    if (qso.netSessionId && !sessionRecords.has(qso.netSessionId)) {
      sessionRecords.set(qso.netSessionId, {
        netSessionId: qso.netSessionId,
        netName: qso.netName,
      });
    }
  }
  const sessions = [...sessionRecords.values()];

  band.innerHTML = '<option value="">All bands</option>' + bands.map((value) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`,
  ).join("");
  mode.innerHTML = '<option value="">All modes</option>' + modes.map((value) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`,
  ).join("");
  session.innerHTML = '<option value="">Choose a session</option>' + sessions.map((qso) =>
    `<option value="${escapeHtml(qso.netSessionId)}">${escapeHtml(qso.netName || qso.netSessionId)}</option>`,
  ).join("");
  syncFilterControls();
}

function effectiveFilters() {
  const effective = { ...filters };
  if (currentView === "today") effective.period = "today";
  if (currentView === "session") effective.session = filters.session;
  if (currentView !== "session") effective.session = "";
  return effective;
}

function renderActiveFilters(visibleCount) {
  const state = effectiveFilters();
  const entries = activeFilterLabels(state);
  if (filters.entryType) {
    const labels = { free: "Free entry", net: "Net entry", heard: "Heard only" };
    entries.push(["entryType", labels[filters.entryType] || filters.entryType]);
  }
  activeFilters.innerHTML = entries.map(([key, label]) => `
    <button type="button" class="active-filter" data-remove-map-filter="${key}" aria-label="Remove ${escapeHtml(label)} filter">
      ${escapeHtml(label)} <span aria-hidden="true">×</span>
    </button>
  `).join("");
  mapContext.textContent = activeFilters.childElementCount
    ? `${visibleCount} of ${qsos.length} contacts match this view`
    : `${visibleCount} contacts in this view`;
}

function updateUrl() {
  const url = new URL(location.href);
  url.search = "";
  url.searchParams.set("view", currentView);
  if (parameters.get("qso")) url.searchParams.set("qso", parameters.get("qso"));
  if (filters.query) url.searchParams.set("callsign", filters.query);
  if (currentView === "history" && filters.period) url.searchParams.set("period", filters.period);
  if (currentView === "session" && filters.session) url.searchParams.set("session", filters.session);
  if (filters.band) url.searchParams.set("band", filters.band);
  if (filters.mode) url.searchParams.set("mode", filters.mode);
  if (filters.entryType) url.searchParams.set("entryType", filters.entryType);
  history.replaceState(null, "", `${url.pathname}${url.search}`);
}

function renderUnplaced(records, visibleCount = 0) {
  if (!records.length) {
    unplacedList.innerHTML = visibleCount
      ? `<p>All ${visibleCount} visible contact${visibleCount === 1 ? " is" : "s are"} placed.</p>`
      : "<p>No contacts are in the current filtered view.</p>";
    return;
  }
  unplacedList.innerHTML = records.map(({ qso, code, reason, action }) => `
    <article data-location-state="${escapeHtml(code || "unknown")}">
      <div>
        <strong>${escapeHtml(qso.callsign || "Open entry")}</strong>
        <span>${escapeHtml(reason)}</span>
        <small>${escapeHtml(action || "")}</small>
      </div>
      <a href="/?qso=${encodeURIComponent(qso.id)}">Edit entry</a>
    </article>
  `).join("");
}

function renderContactList(records) {
  mapContactStatus.textContent = records.length
    ? `${records.length} placed contact${records.length === 1 ? "" : "s"} in map order`
    : "No placed contacts in this view";
  mapContactList.innerHTML = records.map(({ qso, target }) => {
    const type = qso.heardOnly ? "Heard only" : qso.entryMode === "net" ? "Net" : "Free";
    const details = [type, qso.band, qso.radioMode, target?.label].filter(Boolean).join(" · ");
    return `
      <li>
        <button type="button" data-focus-map-qso="${escapeHtml(qso.id)}">
          <span><strong>${escapeHtml(qso.callsign || "Open entry")}</strong>${escapeHtml(details)}</span>
          <span aria-hidden="true">Show ↗</span>
        </button>
      </li>
    `;
  }).join("");
}

async function renderMap() {
  clearTimeout(renderTimer);
  const visible = filterMapQsos(qsos, effectiveFilters());
  mapError.hidden = true;
  renderActiveFilters(visible.length);
  updateUrl();

  if (!qsos.length) {
    locationMap.hidden = true;
    mapEmpty.hidden = false;
    mapEmpty.querySelector("p").textContent = "No contacts to map yet.";
    mapEmpty.querySelector("small").textContent = "Log a QSO to begin building your location view.";
    mapStatus.textContent = "No QSO entries";
    renderContactList([]);
    renderUnplaced([], 0);
    return;
  }
  if (!visible.length) {
    locationMap.hidden = true;
    mapEmpty.hidden = false;
    mapEmpty.querySelector("p").textContent = "No contacts match this view.";
    mapEmpty.querySelector("small").textContent = "Clear a filter or choose another period to continue exploring.";
    mapStatus.textContent = "No filtered contacts";
    renderContactList([]);
    renderUnplaced([], 0);
    return;
  }
  locationMap.hidden = false;
  mapEmpty.hidden = true;
  try {
    const result = await renderLocationMap(visible, locationMap, mapStatus, {
      focusQso: parameters.get("qso"),
      focusCallsign: filters.query,
      localLocator,
    });
    if (result) {
      renderContactList(result.contacts || []);
      renderUnplaced(result.unavailable, visible.length);
    }
  } catch (error) {
    locationMap.hidden = true;
    mapEmpty.hidden = false;
    mapEmpty.querySelector("p").textContent = "The map library is unavailable.";
    mapEmpty.querySelector("small").textContent = "Your contacts and their correction actions remain available below.";
    mapStatus.textContent = "The map is temporarily unavailable.";
    mapError.textContent = `Map unavailable: ${error.message}`;
    mapError.hidden = false;
    renderContactList([]);
    renderUnplaced(visible.map((qso) => ({
      qso,
      code: "map-unavailable",
      reason: "The map library is unavailable. The contact is still available in the logbook.",
      action: "Open the QSO to view or correct its saved details.",
    })), visible.length);
  }
}

function queueRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(renderMap, 100);
}

async function loadMap() {
  try {
    const [{ result: qsoResult }, { result: sessionResult }] = await Promise.all([
      requestJson("/api/qsos", {}, {
        name: "map-qsos",
        onSlow: () => { mapStatus.textContent = "Loading contacts. The map will appear when ready…"; },
      }),
      requestJson("/api/net-sessions", {}, {
        name: "map-sessions",
        onSlow: () => { mapStatus.textContent = "Loading sessions. The map will appear when ready…"; },
      }),
    ]);
    qsos = qsoResult.records;
    netSessions = sessionResult.records;
    if (!hasExplicitView && !parameters.get("qso") && !parameters.get("callsign")) {
      const initial = chooseInitialMapView(qsos, netSessions);
      currentView = initial.view;
      filters.period = initial.period;
      filters.session = initial.session;
    }
    updateChoices();
    localStationLocator.value = localLocator;
    localStationHelp.textContent = localLocator
      ? `Using ${localLocator.toUpperCase()}. Lines connect your station to the visible locations.`
      : "A Maidenhead locator is stored only in this browser.";
    await renderMap();
    if (!parameters.get("qso")) restoreViewPosition();
  } catch (error) {
    mapStatus.textContent = "The map could not be loaded.";
    mapError.textContent = `Map unavailable: ${error.message}`;
    mapError.hidden = false;
  }
}

document.querySelectorAll("[data-map-view]").forEach((button) => {
  button.addEventListener("click", () => {
    currentView = button.dataset.mapView;
    if (currentView === "today") filters.period = "today";
    if (currentView === "history") filters.period = "";
    if (currentView === "session" && !filters.session) {
      filters.session = session.options[1]?.value || "";
    }
    syncFilterControls();
    renderMap();
  });
});
search.addEventListener("input", () => {
  filters.query = search.value.trim().toUpperCase();
  parameters.delete("qso");
  queueRender();
});
period.addEventListener("change", () => { filters.period = period.value; renderMap(); });
session.addEventListener("change", () => { filters.session = session.value; renderMap(); });
band.addEventListener("change", () => { filters.band = band.value; renderMap(); });
mode.addEventListener("change", () => { filters.mode = mode.value; renderMap(); });
entryType.addEventListener("change", () => { filters.entryType = entryType.value; renderMap(); });
document.querySelector("#clearMapFilters").addEventListener("click", () => {
  Object.assign(filters, { query: "", period: "", session: "", band: "", mode: "", entryType: "" });
  parameters.delete("qso");
  parameters.delete("callsign");
  syncFilterControls();
  renderMap();
});
activeFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-map-filter]");
  if (!button) return;
  const key = button.dataset.removeMapFilter;
  if (key === "period" && currentView === "today") {
    currentView = "history";
  }
  if (key === "session" && currentView === "session") {
    currentView = "history";
  }
  filters[key] = key === "net" || key === "heard" ? false : "";
  parameters.delete("qso");
  syncFilterControls();
  renderMap();
});
mapContactList.addEventListener("click", (event) => {
  const button = event.target.closest("[data-focus-map-qso]");
  if (!button) return;
  if (focusMapQso(button.dataset.focusMapQso)) {
    locationMap.scrollIntoView({ block: "center", behavior: "smooth" });
    locationMap.focus({ preventScroll: true });
  }
});
localStationForm.addEventListener("submit", (event) => {
  event.preventDefault();
  localLocator = localStationLocator.value.trim().toUpperCase();
  localStationLocator.setCustomValidity(
    localLocator && !maidenheadToCoordinates(localLocator)
      ? "Enter a valid Maidenhead locator, such as FN54."
      : "",
  );
  if (!localStationForm.reportValidity()) return;
  if (localLocator) localStorage.setItem(LOCAL_STATION_KEY, localLocator);
  else localStorage.removeItem(LOCAL_STATION_KEY);
  localStationHelp.textContent = localLocator
    ? `Using ${localLocator}. Lines connect your station to the visible locations.`
    : "A Maidenhead locator is stored only in this browser.";
  renderMap();
});
clearLocalStation.addEventListener("click", () => {
  localLocator = "";
  localStationLocator.value = "";
  localStorage.removeItem(LOCAL_STATION_KEY);
  localStationHelp.textContent = "A Maidenhead locator is stored only in this browser.";
  renderMap();
});

loadMap();
