let installPrompt;
const installButton = document.querySelector("#installCheckinApp");

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event;
  if (installButton) installButton.hidden = false;
});

installButton?.addEventListener("click", async () => {
  if (!installPrompt) return;

  installButton.disabled = true;
  try {
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") installButton.hidden = true;
  } catch (error) {
    console.error("Could not open the Checkin install prompt.", error);
  } finally {
    installPrompt = undefined;
    installButton.disabled = false;
  }
});

window.addEventListener("appinstalled", () => {
  installPrompt = undefined;
  if (installButton) installButton.hidden = true;
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/checkin-sw.js", { scope: "/" })
      .catch((error) => console.error("Could not enable Checkin offline support.", error));
  });
}
