(() => {
  let savedTheme = localStorage.getItem("checkin-theme");
  try {
    const preferences = JSON.parse(localStorage.getItem("checkin-preferences") || "{}");
    if (!savedTheme && ["light", "dark"].includes(preferences.theme)) {
      savedTheme = preferences.theme;
    }
    document.documentElement.dataset.animations =
      preferences.animationsEnabled === false ? "disabled" : "enabled";
  } catch (error) {
    console.warn("Checkin preferences could not be restored.", error);
    document.documentElement.dataset.animations = "enabled";
  }

  document.documentElement.dataset.theme =
    savedTheme === "light" || savedTheme === "dark"
      ? savedTheme
      : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
})();
