import {
  loadPreferences,
  resolvedTheme,
  savePreferences,
} from "./personalization.js";

const STATES = ["loading", "success", "warning", "error"];

export function setFeedback(element, message = "", state = "", { busy = false } = {}) {
  element.textContent = message;
  element.classList.remove(...STATES);
  if (STATES.includes(state)) element.classList.add(state);
  if (busy) element.setAttribute("aria-busy", "true");
  else element.removeAttribute("aria-busy");
}

export function syncThemeControl(button, meta) {
  const isDark = document.documentElement.dataset.theme === "dark";
  button.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  button.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
  button.querySelector(".theme-label").textContent = isDark ? "Light" : "Dark";
  meta.content = isDark ? "#141416" : "#F4F4F2";
}

export function initializeThemeControl({
  button,
  meta,
  onChange = () => {},
  onError = (error) => console.error("Theme preference could not be saved.", error),
}) {
  let preferences = loadPreferences();

  function applyTheme(theme, { persist = true } = {}) {
    document.documentElement.dataset.theme = resolvedTheme(theme);
    document.documentElement.dataset.animations =
      preferences.animationsEnabled ? "enabled" : "disabled";
    if (persist) {
      try {
        preferences = savePreferences({ ...preferences, theme });
      } catch (error) {
        onError(error);
      }
    }
    syncThemeControl(button, meta);
    onChange(preferences);
  }

  button.addEventListener("click", () => {
    applyTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark");
  });
  syncThemeControl(button, meta);

  return {
    applyTheme,
    setPreferences(nextPreferences) {
      preferences = nextPreferences;
    },
    sync: () => syncThemeControl(button, meta),
  };
}

export function showUndoNotice(message, undoAction, { duration = 10_000 } = {}) {
  let notice = document.querySelector("#undoNotice");
  if (!notice) {
    notice = document.createElement("aside");
    notice.id = "undoNotice";
    notice.className = "undo-notice";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    notice.innerHTML = `
      <span class="undo-message"></span>
      <button class="secondary-button" type="button">Undo</button>
    `;
    document.body.append(notice);
  }

  clearTimeout(notice.undoTimer);
  notice.querySelector(".undo-message").textContent = message;
  const button = notice.querySelector("button");
  button.disabled = false;
  button.textContent = "Undo";
  button.onclick = async () => {
    button.disabled = true;
    button.textContent = "Restoring…";
    try {
      await undoAction();
      notice.hidden = true;
    } catch (error) {
      button.textContent = "Undo failed";
      button.title = error.message;
      button.disabled = false;
    }
  };
  notice.hidden = false;
  notice.undoTimer = setTimeout(() => {
    notice.hidden = true;
  }, duration);
}
