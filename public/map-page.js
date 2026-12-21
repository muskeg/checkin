import { renderLocationMap } from "./map.js";

const themeButton = document.querySelector("#themeButton");
const themeMeta = document.querySelector('meta[name="theme-color"]');
const locationMap = document.querySelector("#locationMap");
const mapStatus = document.querySelector("#mapStatus");
const mapError = document.querySelector("#mapError");

function syncThemeControl() {
  const isDark = document.documentElement.dataset.theme === "dark";
  themeButton.setAttribute("aria-label", `Switch to ${isDark ? "light" : "dark"} mode`);
  themeButton.querySelector(".theme-icon").textContent = isDark ? "☀" : "☾";
  themeButton.querySelector(".theme-label").textContent = isDark ? "Light" : "Dark";
  themeMeta.content = isDark ? "#0e1511" : "#f3f0e8";
}

themeButton.addEventListener("click", () => {
  const theme = document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  document.documentElement.dataset.theme = theme;
  localStorage.setItem("checkin-theme", theme);
  syncThemeControl();
});

async function loadMap() {
  try {
    const response = await fetch("/api/qsos");
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    await renderLocationMap(result.records, locationMap, mapStatus);
  } catch (error) {
    mapStatus.textContent = "The map could not be loaded.";
    mapError.textContent = `Map unavailable: ${error.message}`;
    mapError.hidden = false;
  }
}

syncThemeControl();
loadMap();
