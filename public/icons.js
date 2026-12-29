const ICONS = new Map([
  ["mdi:radio-tower", "M8 4h8v3h-2v13h-4V7H8zM4 9h2v6H4zm14 0h2v6h-2zM2 7h2v10H2zm18 0h2v10h-2z"],
  ["mdi:tune-variant", "M4 6h10v2H4zm14 0h2v2h-2zM16 5h2v4h-2zM4 12h2v2H4zm6 0h10v2H10zm-2-1h2v4H8zM4 18h10v2H4zm14 0h2v2h-2zm-2-1h2v4h-2z"],
  ["mdi:calendar-check-outline", "M5 3h2v3h10V3h2v3h3v16H2V6h3zm-1 7v10h16V10zm3 5 3 3 7-7 1.5 1.5L10 20l-4.5-4.5z"],
  ["mdi:clock-outline", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 2a8 8 0 1 1 0 16 8 8 0 0 1 0-16zm-1 2h2v6l4 2-1 1.7-5-2.7z"],
  ["mdi:radio", "M4 5h16a2 2 0 0 1 2 2v12H2V7a2 2 0 0 1 2-2zm0 2v10h16V7zm2 2h6v2H6zm0 4h6v2H6zm9-4h3v6h-3z"],
  ["mdi:earth", "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm6.7 5H16l-1-3a8 8 0 0 1 3.7 3zM4 12c0-1.2.3-2.3.8-3.3L8 11l2 2v3l2 2-1 2a8 8 0 0 1-7-8zm15.4-3A8 8 0 0 1 12 20v-3l2-2v-3l3-1zM9 4 8 8l-2 1H4.8A8 8 0 0 1 9 4z"],
  ["mdi:magnify", "M10 2a8 8 0 1 0 5 14.2L20.8 22l1.2-1.2-5.8-5A8 8 0 0 0 10 2zm0 2a6 6 0 1 1 0 12 6 6 0 0 1 0-12z"],
  ["mdi:radio-off", "M3 3 1.6 4.4 4 6.8V19h12l4 2 1.4-1.4L3 3zm3 6.6 7.4 7.4H6zM8 5l2 2h8v7h2V7a2 2 0 0 0-2-2zm3 4h2v2h-2z"],
  ["mdi:filter-off-outline", "M3 5h18v2H3zm4 5h10v2H7zm3 5h4v2h-4zM2 2l20 20 1.4-1.4-20-20z"],
  ["mdi:plus", "M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"],
  ["mdi:account-outline", "M12 2a5 5 0 1 1 0 10 5 5 0 0 1 0-10zm0 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm0 10c5 0 9 2.5 9 5v3H3v-3c0-2.5 4-5 9-5zm0 2c-4 0-7 1.8-7 3v1h14v-1c0-1.2-3-3-7-3z"],
  ["mdi:pencil-outline", "m4 16-1 5 5-1L20.5 7.5l-4-4zm2.2 3-1.2.2.2-1.2 10.5-10.5 1 1zM17.2 2.8l4 4 1.2-1.2a1.4 1.4 0 0 0 0-2L21 2.2a1.4 1.4 0 0 0-2 0z"],
  ["mdi:map-marker-path", "M5 3a3 3 0 1 0 0 6 3 3 0 0 0 0-6zm14 12a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM7 7h3a2 2 0 0 1 2 2v5a2 2 0 0 0 2 2h3v2h-3a4 4 0 0 1-4-4V9H7z"],
  ["mdi:account-multiple-outline", "M8 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8zm9 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM8 13c-4 0-7 2-7 4v4h14v-4c0-2-3-4-7-4zm10-2c-.8 0-1.5.1-2.2.3 1 1 1.2 2.3 1.2 3.7v6h6v-5c0-2.5-2-5-5-5z"],
]);

class CheckinIcon extends HTMLElement {
  connectedCallback() {
    const path = ICONS.get(this.getAttribute("icon"));
    this.innerHTML = path
      ? `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="${path}"/></svg>`
      : "";
  }
}

if (!customElements.get("iconify-icon")) customElements.define("iconify-icon", CheckinIcon);
