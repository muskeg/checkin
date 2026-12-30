if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/lookup-sw.js", { scope: "/lookup" })
      .catch((error) => console.error("Could not enable offline lookup shell.", error));
  });
}
