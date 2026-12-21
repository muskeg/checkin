import { confirmDestructiveAction } from "./confirmation-dialog.js";

const list = document.querySelector("#directoryList");
const emptyState = document.querySelector("#directoryEmpty");
const status = document.querySelector("#directoryStatus");
const errorMessage = document.querySelector("#directoryError");
const search = document.querySelector("#directorySearch");
const themeButton = document.querySelector("#themeButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
let contacts = [];

function syncThemeControl() {
  const isDark = document.documentElement.dataset.theme === "dark";
  themeButton.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  themeButton.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
  themeButton.querySelector(".theme-label").textContent = isDark ? "Light" : "Dark";
  themeMeta.content = isDark ? "#0e1511" : "#f3f0e8";
}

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

function render() {
  const needle = search.value.trim().toUpperCase();
  const visible = contacts.filter((contact) =>
    !needle ||
    [
      contact.callsign,
      contact.name,
      contact.clubName,
      contact.city,
      contact.province,
      contact.country,
      contact.gridLocator,
      contact.personalNotes,
    ].some((value) => String(value || "").toUpperCase().includes(needle)),
  );

  list.innerHTML = visible.map((contact) => {
    const location = [contact.city, contact.province, contact.country].filter(Boolean).join(" · ");
    const address = [contact.address, contact.postalCode].filter(Boolean).join(" · ");
    return `
      <article class="operator-card" data-callsign="${escapeHtml(contact.callsign)}">
        <div class="operator-card-heading">
          <div>
            <p class="operator-callsign">${escapeHtml(contact.callsign)}</p>
            <h3>${escapeHtml(contact.name || "Unnamed operator")}</h3>
          </div>
          <span class="source-tag">${escapeHtml(contact.source)}</span>
        </div>
        <dl class="operator-facts">
          <div><dt>Location</dt><dd>${escapeHtml(location || "Not available")}</dd></div>
          <div><dt>Locator</dt><dd>${escapeHtml(contact.gridLocator || "Not available")}</dd></div>
          <div><dt>Club</dt><dd>${escapeHtml(contact.clubName || "Not listed")}</dd></div>
          <div><dt>Address</dt><dd>${escapeHtml(address || "Not disclosed")}</dd></div>
        </dl>
        <div class="operator-history">
          <span><strong>${contact.qsoCount}</strong> logged QSO${contact.qsoCount === 1 ? "" : "s"}</span>
          <span>First ${escapeHtml(formatDate(contact.firstLoggedAt))}</span>
          <span>Latest ${escapeHtml(formatDate(contact.lastLoggedAt))}</span>
        </div>
        <form class="operator-notes">
          <label>
            Personal notes
            <textarea name="personalNotes" rows="3" maxlength="4000" placeholder="Add details only you know…">${escapeHtml(contact.personalNotes || "")}</textarea>
          </label>
          <div class="notes-actions">
            <span class="notes-status" role="status" aria-live="polite"></span>
            <div class="operator-actions">
              <button class="danger-text-button" type="button" data-delete-contact>Delete entry</button>
              <button class="secondary-button" type="submit">Save note</button>
            </div>
          </div>
        </form>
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
}

async function loadDirectory() {
  try {
    const response = await fetch("/api/directory");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Directory could not be loaded.");
    contacts = result.records;
    if (result.warning) {
      errorMessage.textContent = result.warning;
      errorMessage.hidden = false;
    }
    render();
  } catch (error) {
    status.textContent = "Directory unavailable";
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
  }
}

search.addEventListener("input", render);
list.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-contact]");
  if (!button) return;
  const card = button.closest(".operator-card");
  const contact = contacts.find((entry) => entry.callsign === card.dataset.callsign);
  if (!contact) return;

  const logSummary = contact.qsoCount === 1
    ? "its associated log entry"
    : `all ${contact.qsoCount} associated log entries`;
  const confirmed = await confirmDestructiveAction({
    title: `Delete ${contact.callsign}?`,
    message: `This will permanently delete the directory entry and ${logSummary}. This cannot be undone.`,
    confirmLabel: "Delete entry and logs",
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
  } catch (error) {
    errorMessage.textContent = error.message;
    errorMessage.hidden = false;
    button.disabled = false;
  }
});
list.addEventListener("submit", async (event) => {
  const form = event.target.closest(".operator-notes");
  if (!form) return;
  event.preventDefault();
  const card = form.closest(".operator-card");
  const statusLine = form.querySelector(".notes-status");
  const button = form.querySelector('button[type="submit"]');
  button.disabled = true;
  statusLine.textContent = "Saving…";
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
    statusLine.textContent = "Saved";
  } catch (error) {
    statusLine.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});
themeButton.addEventListener("click", () => {
  document.documentElement.dataset.theme =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  localStorage.setItem("checkin-theme", document.documentElement.dataset.theme);
  syncThemeControl();
});

syncThemeControl();
loadDirectory();
