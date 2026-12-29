let installPrompt;
const installButton = document.querySelector("#installLookupApp");

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  installButton.hidden = false;
});

installButton.addEventListener("click", async () => {
  if (!installPrompt) return;

  installButton.disabled = true;
  try {
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") installButton.hidden = true;
  } catch (error) {
    console.error("Could not open the app install prompt.", error);
  } finally {
    installPrompt = undefined;
    installButton.disabled = false;
  }
});

window.addEventListener("appinstalled", () => {
  installPrompt = undefined;
  installButton.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/lookup-sw.js", { scope: "/lookup" })
      .catch((error) => console.error("Could not enable offline lookup shell.", error));
  });
}
