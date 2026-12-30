if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/checkin-sw.js", { scope: "/" })
      .catch((error) => console.error("Could not enable Checkin offline support.", error));
  });
}
