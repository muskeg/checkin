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
  const normalized = query.trim().toUpperCase();
  input.value = normalized;
  if (normalized.length < 2) {
    status.textContent = "Enter at least two characters to search.";
    list.innerHTML = "";
    emptyState.hidden = true;
    errorMessage.hidden = true;
    return;
  }

  button.disabled = true;
  input.disabled = true;
  status.textContent = `Looking up ${normalized}…`;
  emptyState.hidden = true;
  errorMessage.hidden = true;
  list.setAttribute("aria-busy", "true");
  try {
    const { result } = await requestJson(
      `/api/callsigns/search?q=${encodeURIComponent(normalized)}`,
      {},
      {
        name: "callsign-lookup",
        timeoutMs: 7000,
        onSlow: () => {
          status.textContent = `The ISED directory is still searching for ${normalized}…`;
        },
      },
    );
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
    renderRecords([]);
    status.textContent = "Lookup unavailable";
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  } finally {
    button.disabled = false;
    input.disabled = false;
    list.removeAttribute("aria-busy");
    input.focus();
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  search(input.value);
});

input.addEventListener("input", () => {
  input.value = input.value.toUpperCase();
});

const initialQuery = parameters.get("q") || "";
input.value = initialQuery;
if (initialQuery) search(initialQuery, { updateUrl: false });
else input.focus();
