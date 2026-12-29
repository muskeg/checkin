const NAVIGATION_KEY = "checkin-navigation";

function readState(storage) {
  try {
    const value = JSON.parse(storage.getItem(NAVIGATION_KEY) || "{}");
    return value && typeof value === "object" ? value : {};
  } catch {
    return {};
  }
}

function normalizeViewPath(pathname) {
  return pathname === "/" ? "/" : pathname.replace(/\/+$/, "");
}

function localHref(value) {
  if (typeof value !== "string" || !value) return "";
  try {
    const url = new URL(value, "http://checkin.local");
    if (!url.pathname.startsWith("/")) return "";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "";
  }
}

export function viewHrefFor(path, state) {
  const normalized = normalizeViewPath(path);
  const href = localHref(state?.[normalized]?.href);
  if (!href) return normalized;
  const url = new URL(href, "http://checkin.local");
  if (normalizeViewPath(url.pathname) !== normalized) return normalized;
  return href;
}

export function rememberViewState({
  storage = globalThis.sessionStorage,
  location = globalThis.location,
  scrollY = globalThis.scrollY,
} = {}) {
  const state = readState(storage);
  const path = normalizeViewPath(location.pathname);
  state[path] = {
    href: `${path}${location.search || ""}`,
    scrollY: Math.max(0, Math.round(Number(scrollY) || 0)),
  };
  storage.setItem(NAVIGATION_KEY, JSON.stringify(state));
  return state;
}

export function restoreViewPosition({
  storage = globalThis.sessionStorage,
  location = globalThis.location,
  scrollTo = globalThis.scrollTo,
} = {}) {
  const state = readState(storage);
  const path = normalizeViewPath(location.pathname);
  const saved = state[path];
  const currentHref = `${path}${location.search || ""}`;
  if (!saved || saved.href !== currentHref) return false;
  requestAnimationFrame(() => {
    requestAnimationFrame(() => scrollTo({ top: saved.scrollY, behavior: "auto" }));
  });
  return true;
}

export function initializeSharedNavigation() {
  const state = readState(sessionStorage);
  const currentPath = normalizeViewPath(location.pathname);

  document.querySelectorAll("[data-view-path]").forEach((link) => {
    link.href = viewHrefFor(link.dataset.viewPath, state);
  });

  const logbookHref = viewHrefFor("/", state);
  document.querySelectorAll("[data-back-to-logbook]").forEach((link) => {
    link.href = logbookHref;
  });
  document.querySelectorAll("[data-back-to-origin]").forEach((link) => {
    const origin = state.returnTo?.for === currentPath ? state.returnTo : null;
    link.href = localHref(origin?.href) || logbookHref;
    if (origin) {
      link.textContent = `← Back to ${origin.label}`;
    }
  });

  document.addEventListener("click", (event) => {
    const anchor = event.target.closest("a[href]");
    if (!anchor || event.defaultPrevented || anchor.target === "_blank") return;
    const destination = new URL(anchor.href, location.href);
    if (
      destination.origin === location.origin &&
      destination.pathname !== currentPath
    ) {
      const nextState = rememberViewState();
      nextState.returnTo = {
        for: normalizeViewPath(destination.pathname),
        href: `${currentPath}${location.search || ""}`,
        label: currentPath === "/" ? "logbook" : currentPath.slice(1),
      };
      sessionStorage.setItem(NAVIGATION_KEY, JSON.stringify(nextState));
    }
  }, true);
  window.addEventListener("pagehide", rememberViewState);
}

export function activeFilterLabels(filters) {
  const labels = [];
  if (filters.query) labels.push(["query", `Search: ${filters.query}`]);
  if (filters.period === "today") labels.push(["period", "Today"]);
  if (filters.period === "week") labels.push(["period", "This week"]);
  if (filters.net) labels.push(["net", "Net"]);
  if (filters.heard) labels.push(["heard", "Heard only"]);
  if (filters.session) labels.push(["session", "Net session"]);
  if (filters.band) labels.push(["band", filters.band]);
  if (filters.mode) labels.push(["mode", filters.mode]);
  return labels;
}

export function replaceFilterUrl(filters, preserve = []) {
  const url = new URL(globalThis.location.href);
  ["q", "period", "net", "heard", "session", "band", "mode"].forEach((key) => {
    url.searchParams.delete(key);
  });
  url.searchParams.delete("callsign");
  const aliases = {
    query: "q",
    period: "period",
    net: "net",
    heard: "heard",
    session: "session",
    band: "band",
    mode: "mode",
  };
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== "" && value !== false && aliases[key]) {
      url.searchParams.set(aliases[key], key === "net" || key === "heard" ? "1" : value);
    }
  });
  preserve.forEach((key) => {
    const value = new URLSearchParams(globalThis.location.search).get(key);
    if (value) url.searchParams.set(key, value);
  });
  history.replaceState(null, "", `${url.pathname}${url.search}`);
}
