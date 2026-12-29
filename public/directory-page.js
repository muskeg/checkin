import { confirmDestructiveAction } from "./confirmation-dialog.js";
import { requestJson } from "./network.js";
import { directorySearchMatches } from "./directory.js";
import { filterQsos } from "./logbook.js";
import {
  activeFilterLabels,
  initializeSharedNavigation,
  replaceFilterUrl,
  restoreViewPosition,
} from "./navigation.js";
import { initializeThemeControl, setFeedback, showUndoNotice } from "./ui.js";

const list = document.querySelector("#directoryList");
const emptyState = document.querySelector("#directoryEmpty");
const status = document.querySelector("#directoryStatus");
const errorMessage = document.querySelector("#directoryError");
const search = document.querySelector("#directorySearch");
const sort = document.querySelector("#directorySort");
const period = document.querySelector("#directoryPeriod");
const band = document.querySelector("#directoryBand");
const mode = document.querySelector("#directoryMode");
const session = document.querySelector("#directorySession");
const filterStatus = document.querySelector("#directoryFilterStatus");
const activeFilters = document.querySelector("#directoryActiveFilters");
const themeButton = document.querySelector("#themeButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
let contacts = [];
const expandedContacts = new Set();
const detailRequests = new Set();
const parameters = new URLSearchParams(location.search);
const requestedCallsign = parameters.get("callsign");
sort.value = parameters.get("sort") || "callsign";
const filters = {
  query: parameters.get("q") || requestedCallsign || "",
  period: parameters.get("period") || "",
  net: parameters.get("net") === "1",
  heard: parameters.get("heard") === "1",
  session: parameters.get("session") || "",
  band: parameters.get("band") || "",
  mode: parameters.get("mode") || "",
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

function formatDate(value) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(value));
}

function formatDateTime(value) {
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

function historyMarkup(contact) {
  if (!contact.history?.length) return "";
  return `
    <section class="operator-contact-history" aria-labelledby="operator-history-${encodeURIComponent(contact.callsign)}">
      <div class="operator-detail-heading">
        <h4 id="operator-history-${encodeURIComponent(contact.callsign)}">Contact history</h4>
        <span>${contact.history.length}</span>
      </div>
      <div class="operator-history-list">
        ${contact.history.map((qso) => `
          <article>
            <div>
              <strong>${escapeHtml(formatDateTime(qso.occurredAt))}</strong>
              <span>${escapeHtml([qso.band, qso.radioMode, qso.frequency].filter(Boolean).join(" · ") || "No radio details")}</span>
              ${qso.comments ? `<p>${escapeHtml(qso.comments)}</p>` : ""}
            </div>
            <nav aria-label="Actions for ${escapeHtml(contact.callsign)} contact">
              <a href="/?qso=${encodeURIComponent(qso.id)}">Open QSO</a>
              <a href="/map?qso=${encodeURIComponent(qso.id)}">Map</a>
            </nav>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function qsoFilters() {
  return { ...filters, query: "" };
}

function render() {
  const visible = contacts.filter((contact) => {
    const operatorMatches = directorySearchMatches(contact, filters.query);
    const matchingQsos = filterQsos(contact.history || [], qsoFilters());
    return operatorMatches && (
      !filters.period &&
      !filters.net &&
      !filters.heard &&
      !filters.session &&
      !filters.band &&
      !filters.mode ||
      matchingQsos.length > 0
    );
  });

  visible.sort((a, b) => {
    if (sort.value === "recent") {
      return String(b.lastLoggedAt || "").localeCompare(String(a.lastLoggedAt || ""));
    }
    if (sort.value === "frequent") {
      return b.qsoCount - a.qsoCount ||
        String(b.lastLoggedAt || "").localeCompare(String(a.lastLoggedAt || ""));
    }
    return a.callsign.localeCompare(b.callsign);
  });

  list.innerHTML = visible.map((contact) => {
    const location = [contact.city, contact.province, contact.country].filter(Boolean).join(" · ");
    const address = [contact.address, contact.postalCode].filter(Boolean).join(" · ");
    const isExpanded = expandedContacts.has(contact.callsign);
    const detailStatus = contact.detailState === "loading"
      ? "Refreshing official ISED details…"
      : contact.detailWarning || (contact.source === "ISED"
        ? "Official ISED details loaded."
        : "Open to load official ISED details on demand.");
    return `
      <article class="operator-card" id="operator-${encodeURIComponent(contact.callsign)}" data-callsign="${escapeHtml(contact.callsign)}">
        <div class="operator-card-heading">
          <div>
            <p class="operator-callsign"><a href="/directory?callsign=${encodeURIComponent(contact.callsign)}" aria-label="Permalink for ${escapeHtml(contact.callsign)}">${escapeHtml(contact.callsign)}</a></p>
            <h3>${escapeHtml(contact.name || "Unnamed operator")}</h3>
          </div>
          ${contact.source ? `<span class="operator-source">${contact.source === "ISED" ? "ISED details loaded" : "Saved local details"}</span>` : ""}
        </div>
        <dl class="operator-facts">
          <div><dt>Location</dt><dd>${escapeHtml(location || "Not available")}</dd></div>
          <div><dt>Locator</dt><dd>${escapeHtml(contact.gridLocator || "Not available")}</dd></div>
        </dl>
        <div class="operator-activity">
          <span><strong>${contact.qsoCount}</strong> logged QSO${contact.qsoCount === 1 ? "" : "s"}</span>
          <span>Latest ${escapeHtml(formatDate(contact.lastLoggedAt))}</span>
        </div>
        <div class="operator-explore-actions">
          <a class="primary-button" href="/?callsign=${encodeURIComponent(contact.callsign)}">Log new QSO</a>
          <a class="text-button" href="/map?callsign=${encodeURIComponent(contact.callsign)}">View on map</a>
        </div>
        <details class="operator-record-details"${isExpanded ? " open" : ""}>
          <summary>History, notes & record actions</summary>
          <div class="operator-record-body">
            <section class="operator-official-data" aria-labelledby="operator-official-${encodeURIComponent(contact.callsign)}">
              <h4 id="operator-official-${encodeURIComponent(contact.callsign)}">Directory data</h4>
              <p class="operator-detail-status" data-directory-detail-status role="status" aria-live="polite">${escapeHtml(detailStatus)}</p>
              <dl class="operator-facts">
                <div><dt>Club</dt><dd>${escapeHtml(contact.clubName || "Not listed")}</dd></div>
                <div><dt>Address</dt><dd>${escapeHtml(address || "Not disclosed")}</dd></div>
                <div><dt>First logged</dt><dd>${escapeHtml(formatDate(contact.firstLoggedAt))}</dd></div>
              </dl>
            </section>
            ${historyMarkup(contact)}
            <form class="operator-notes">
              <label>
                Personal note
                <textarea name="personalNotes" rows="3" maxlength="4000" placeholder="Add details only you know…">${escapeHtml(contact.personalNotes || "")}</textarea>
              </label>
              <div class="notes-actions">
                <span class="notes-status" role="status" aria-live="polite"></span>
                <button class="secondary-button" type="submit">Save note</button>
              </div>
            </form>
            <div class="operator-danger-zone">
              <div>
                <strong>Delete this operator</strong>
                <span>This also removes ${contact.qsoCount} associated log ${contact.qsoCount === 1 ? "entry" : "entries"}.</span>
              </div>
              <button class="danger-text-button" type="button" data-delete-contact>Delete entry</button>
            </div>
          </div>
        </details>
      </article>
    `;
  }).join("");

  emptyState.hidden = contacts.length > 0 && visible.length > 0;
  if (contacts.length && !visible.length) {
    emptyState.querySelector("p").textContent = "No matching operators.";
    emptyState.querySelector("small").textContent = "Try another callsign, name, or location.";
  } else {
    emptyState.querySelector("p").textContent = "No logged callsigns yet.";
    emptyState.querySelector("small").textContent = "Contacts appear here as soon as you log their callsign.";
  }
  status.textContent = `${visible.length} of ${contacts.length} operator${contacts.length === 1 ? "" : "s"} shown`;
  filterStatus.textContent = activeFilterLabels(filters).length
    ? `${visible.length} operators match the active view`
    : "Showing every operator in the directory";
  activeFilters.innerHTML = activeFilterLabels(filters).map(([key, label]) => `
    <button type="button" class="active-filter" data-remove-directory-filter="${key}" aria-label="Remove ${escapeHtml(label)} filter">
      ${escapeHtml(label)} <span aria-hidden="true">×</span>
    </button>
  `).join("");
  replaceFilterUrl(filters, ["callsign"]);
  const sortUrl = new URL(location.href);
  if (sort.value === "callsign") sortUrl.searchParams.delete("sort");
  else sortUrl.searchParams.set("sort", sort.value);
  history.replaceState(null, "", `${sortUrl.pathname}${sortUrl.search}`);
}

function updateChoices() {
  const qsos = contacts.flatMap((contact) => contact.history || []);
  const unique = (values) => [...new Set(values.filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  band.innerHTML = '<option value="">All bands</option>' + unique(qsos.map((qso) => qso.band)).map((value) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`,
  ).join("");
  mode.innerHTML = '<option value="">All modes</option>' + unique(qsos.map((qso) => qso.radioMode)).map((value) =>
    `<option value="${escapeHtml(value)}">${escapeHtml(value)}</option>`,
  ).join("");
  const sessions = [...new Map(qsos
    .filter((qso) => qso.netSessionId)
    .map((qso) => [qso.netSessionId, qso]))
    .values()];
  session.innerHTML = '<option value="">All sessions</option>' + sessions.map((qso) =>
    `<option value="${escapeHtml(qso.netSessionId)}">${escapeHtml(qso.netName || qso.netSessionId)}</option>`,
  ).join("");
  syncFilterControls();
}

function syncFilterControls() {
  search.value = filters.query;
  period.value = filters.period;
  band.value = filters.band;
  mode.value = filters.mode;
  session.value = filters.session;
}

async function loadDirectory() {
  try {
    const { result } = await requestJson("/api/directory", {}, {
      name: "directory-list",
      onSlow: () => {
        status.textContent = "Loading directory… local records will appear first when available.";
      },
    });
    contacts = result.records;
    updateChoices();
    if (result.warning) {
      errorMessage.textContent = result.warning;
      errorMessage.hidden = false;
    }
    render();
    if (requestedCallsign) {
      document.getElementById(`operator-${encodeURIComponent(requestedCallsign)}`)?.scrollIntoView({
        block: "start",
      });
    } else {
      restoreViewPosition();
    }
  } catch (error) {
    status.textContent = "Directory unavailable";
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  }
}

async function loadDirectoryDetails(contact) {
  if (contact.detailState === "loaded" || detailRequests.has(contact.callsign)) return;
  detailRequests.add(contact.callsign);
  contact.detailState = "loading";
  contact.detailWarning = "";
  render();
  try {
    const { result } = await requestJson(`/api/directory/${encodeURIComponent(contact.callsign)}`, {}, {
      name: "directory-detail",
      timeoutMs: 5000,
      onSlow: () => {
        contact.detailWarning = "Official details are taking longer than expected. Saved details remain usable.";
        render();
      },
    });
    Object.assign(contact, result.record, {
      detailState: "loaded",
      detailWarning: result.warning || "",
    });
  } catch (error) {
    contact.detailState = "loaded";
    contact.detailWarning = error.message;
  } finally {
    detailRequests.delete(contact.callsign);
    render();
  }
}

search.addEventListener("input", () => {
  filters.query = search.value.trim();
  render();
});
sort.addEventListener("change", render);
period.addEventListener("change", () => { filters.period = period.value; render(); });
band.addEventListener("change", () => { filters.band = band.value; render(); });
mode.addEventListener("change", () => { filters.mode = mode.value; render(); });
session.addEventListener("change", () => { filters.session = session.value; render(); });
activeFilters.addEventListener("click", (event) => {
  const button = event.target.closest("[data-remove-directory-filter]");
  if (!button) return;
  filters[button.dataset.removeDirectoryFilter] = ["net", "heard"].includes(button.dataset.removeDirectoryFilter)
    ? false
    : "";
  syncFilterControls();
  render();
});
document.querySelector("#clearDirectoryFilters").addEventListener("click", () => {
  Object.assign(filters, {
    query: "",
    period: "",
    net: false,
    heard: false,
    session: "",
    band: "",
    mode: "",
  });
  parameters.delete("callsign");
  const url = new URL(location.href);
  url.searchParams.delete("callsign");
  history.replaceState(null, "", `${url.pathname}${url.search}`);
  syncFilterControls();
  render();
});
list.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-contact]");
  if (!button) return;
  const card = button.closest(".operator-card");
  const contact = contacts.find((entry) => entry.callsign === card.dataset.callsign);
  if (!contact) return;

  const logSummary = contact.qsoCount === 1
    ? "1 associated log entry"
    : `${contact.qsoCount} associated log entries`;
  const noteSummary = contact.personalNotes ? " and its personal note" : "";
  const confirmed = await confirmDestructiveAction({
    title: `Delete ${contact.callsign}?`,
    message:
      `This removes the operator entry, ${logSummary}${noteSummary}. ` +
      "You will have 10 seconds to undo the deletion.",
    confirmLabel: `Delete operator and ${contact.qsoCount} log${contact.qsoCount === 1 ? "" : "s"}`,
  });
  if (!confirmed) return;

  button.disabled = true;
  try {
    const response = await fetch(`/api/contacts/${encodeURIComponent(contact.callsign)}`, {
      method: "DELETE",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Directory entry could not be deleted.");
    contacts = contacts.filter((entry) => entry.callsign !== contact.callsign);
    errorMessage.hidden = true;
    render();
    showUndoNotice(`${contact.callsign} and ${result.deletedQsoCount} log${result.deletedQsoCount === 1 ? "" : "s"} deleted.`, async () => {
      const undoResponse = await fetch(`/api/undo/${encodeURIComponent(result.undoToken)}`, {
        method: "POST",
      });
      const undoResult = await undoResponse.json();
      if (!undoResponse.ok) throw new Error(undoResult.error || "Operator could not be restored.");
      contacts.push(contact);
      await loadDirectory();
    });
  } catch (error) {
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
    button.disabled = false;
  }
});
list.addEventListener("toggle", (event) => {
  const details = event.target.closest(".operator-record-details");
  if (!details) return;
  const card = details.closest(".operator-card");
  const contact = contacts.find((entry) => entry.callsign === card?.dataset.callsign);
  if (!contact) return;
  if (details.open) {
    expandedContacts.add(contact.callsign);
    loadDirectoryDetails(contact);
  } else {
    expandedContacts.delete(contact.callsign);
  }
}, true);
list.addEventListener("submit", async (event) => {
  const form = event.target.closest(".operator-notes");
  if (!form) return;
  event.preventDefault();
  const card = form.closest(".operator-card");
  const statusLine = form.querySelector(".notes-status");
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  setFeedback(statusLine, "Saving…", "loading", { busy: true });
  try {
    const response = await fetch(`/api/contacts/${encodeURIComponent(card.dataset.callsign)}/notes`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ personalNotes: form.elements.personalNotes.value }),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Note could not be saved.");
    const contact = contacts.find((entry) => entry.callsign === card.dataset.callsign);
    contact.personalNotes = result.contact.personalNotes || "";
    setFeedback(statusLine, "Saved", "success");
  } catch (error) {
    setFeedback(statusLine, error.message, "error");
  } finally {
    button.disabled = false;
  }
});
loadDirectory();
