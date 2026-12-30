import { initializeSharedNavigation } from "./navigation.js";
import { requestJson } from "./network.js";
import { initializeThemeControl } from "./ui.js";

const form = document.querySelector("#lookupForm");
const input = document.querySelector("#lookupInput");
const button = document.querySelector("#lookupButton");
const status = document.querySelector("#lookupStatus");
const list = document.querySelector("#lookupList");
const emptyState = document.querySelector("#lookupEmpty");
const errorMessage = document.querySelector("#lookupError");
const parameters = new URLSearchParams(location.search);
let searchTimer;
let searchController;
let searchVersion = 0;

initializeThemeControl({
  button: document.querySelector("#themeButton"),
  meta: document.querySelector('meta[name="theme-color"]'),
});
initializeSharedNavigation();

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function addressMarkup(record, prefix = "") {
  const street = prefix ? record[`${prefix}Address`] : record.address;
  const values = [
    street,
    prefix ? record[`${prefix}City`] : record.city,
    prefix ? record[`${prefix}Province`] : record.province,
    prefix ? record[`${prefix}PostalCode`] : record.postalCode,
    prefix ? "" : record.country,
  ].filter(Boolean);
  return escapeHtml(values.join(" · ") || "Not disclosed");
}

function qualificationsMarkup(qualifications) {
  if (!qualifications?.length) return '<span class="qualification-empty">Not listed</span>';
  return qualifications.map((qualification) => `
    <li>
      <span class="qualification-code">${escapeHtml(qualification.code || "—")}</span>
      <span>${escapeHtml(qualification.name || "Qualification")}</span>
    </li>
  `).join("");
}

function renderRecords(records) {
  list.innerHTML = records.map((record) => {
    const clubNames = [record.clubName, record.clubName2].filter(Boolean);
    return `
      <article class="operator-card lookup-card" data-callsign="${escapeHtml(record.callsign)}">
        <div class="operator-card-heading">
          <div>
            <p class="operator-callsign">${escapeHtml(record.callsign)}</p>
            <h3>${escapeHtml(record.name || "Name not disclosed")}</h3>
          </div>
          <span class="operator-source">Official ISED record</span>
        </div>
        <dl class="operator-facts lookup-facts">
          <div>
            <dt>Personal address</dt>
            <dd>${addressMarkup(record)}</dd>
          </div>
          <div>
            <dt>Club</dt>
            <dd>${escapeHtml(clubNames.join(" · ") || "Not listed")}</dd>
          </div>
          <div>
            <dt>Club address</dt>
            <dd>${addressMarkup(record, "club")}</dd>
          </div>
          <div>
            <dt>Province</dt>
            <dd>${escapeHtml(record.province || "Not disclosed")}</dd>
          </div>
        </dl>
        <section class="lookup-qualifications" aria-labelledby="qualification-${encodeURIComponent(record.callsign)}">
          <h4 id="qualification-${encodeURIComponent(record.callsign)}">Qualifications</h4>
          <ul>${qualificationsMarkup(record.qualifications)}</ul>
        </section>
      </article>
    `;
  }).join("");
}

async function search(query, { updateUrl = true } = {}) {
  clearTimeout(searchTimer);
  searchController?.abort();
  const version = ++searchVersion;
  const normalized = query.trim().toUpperCase();
  input.value = normalized;
  if (normalized.length < 2) {
    button.disabled = false;
    status.textContent = "Enter at least two characters to search.";
    list.innerHTML = "";
    list.removeAttribute("aria-busy");
    emptyState.hidden = true;
    errorMessage.hidden = true;
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.delete("q");
      history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
    return;
  }

  button.disabled = true;
  status.textContent = `Looking up ${normalized}…`;
  emptyState.hidden = true;
  errorMessage.hidden = true;
  list.innerHTML = "";
  list.setAttribute("aria-busy", "true");
  const controller = new AbortController();
  searchController = controller;
  try {
    const { result } = await requestJson(
      `/api/callsigns/search?q=${encodeURIComponent(normalized)}`,
      { signal: controller.signal },
      {
        name: "callsign-lookup",
        timeoutMs: 7000,
        onSlow: () => {
          if (controller.signal.aborted || version !== searchVersion) return;
          status.textContent = `The ISED directory is still searching for ${normalized}…`;
        },
      },
    );
    if (controller.signal.aborted || version !== searchVersion) return;
    renderRecords(result.records);
    emptyState.hidden = result.records.length > 0;
    const shown = result.records.length;
    status.textContent = result.total > shown
      ? `${shown} of ${result.total} matching operator${result.total === 1 ? "" : "s"} shown`
      : `${shown} matching operator${shown === 1 ? "" : "s"}`;
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set("q", normalized);
      history.replaceState(null, "", `${url.pathname}${url.search}`);
    }
  } catch (error) {
    if (controller.signal.aborted || version !== searchVersion || error.name === "AbortError") return;
    renderRecords([]);
    status.textContent = "Lookup unavailable";
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  } finally {
    if (version === searchVersion) {
      searchController = null;
      button.disabled = false;
      list.removeAttribute("aria-busy");
    }
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  search(input.value);
});

input.addEventListener("input", () => {
  input.value = input.value.toUpperCase();
  clearTimeout(searchTimer);
  searchController?.abort();
  searchVersion += 1;
  button.disabled = false;
  list.removeAttribute("aria-busy");

  const normalized = input.value.trim();
  if (normalized.length < 2) {
    search(normalized);
    return;
  }

  list.innerHTML = "";
  emptyState.hidden = true;
  errorMessage.hidden = true;
  status.textContent = "Searching…";
  searchTimer = setTimeout(() => search(normalized), 120);
});

const initialQuery = parameters.get("q") || "";
input.value = initialQuery;
if (initialQuery) search(initialQuery, { updateUrl: false });
else input.focus();
