import { filterQsos } from "./logbook.js";
import { recordPerformance } from "./network.js";

const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const CACHE_KEY = "checkin-map-geocodes";
const CACHE_TTL_MS = 30 * 24 * 60 * 60_000;

let map;
let markerLayer;
let routeLayer;
let stationLayer;
let markerByQso = new Map();
let renderVersion = 0;
let leafletPromise;
let resizeObserver;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Map library timed out while loading."));
    }, 6000);
    const fail = (message) => {
      clearTimeout(timeout);
      reject(new Error(message));
    };
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = LEAFLET_CSS;
    document.head.append(link);

    const script = document.createElement("script");
    script.src = LEAFLET_JS;
    script.onload = () => {
      clearTimeout(timeout);
      if (window.L) resolve(window.L);
      else fail("Map library did not initialize.");
    };
    script.onerror = () => fail("Map library could not be loaded.");
    document.head.append(script);
  });
  return leafletPromise;
}

export function maidenheadToCoordinates(locator) {
  const normalized = String(locator || "").trim().toUpperCase();
  if (!/^[A-R]{2}\d{2}(?:[A-X]{2}(?:\d{2})?)?$/.test(normalized)) return null;

  let longitude = (normalized.charCodeAt(0) - 65) * 20 - 180;
  let latitude = (normalized.charCodeAt(1) - 65) * 10 - 90;
  let longitudeSize = 20;
  let latitudeSize = 10;
  const digits = Number(normalized.slice(2, 4));
  longitude += (digits % 10) * 2;
  latitude += Math.floor(digits / 10) * 1;
  longitudeSize = 2;
  latitudeSize = 1;

  if (normalized.length >= 6) {
    longitude += (normalized.charCodeAt(4) - 65) * (2 / 24);
    latitude += (normalized.charCodeAt(5) - 65) * (1 / 24);
    longitudeSize = 2 / 24;
    latitudeSize = 1 / 24;
  }
  if (normalized.length === 8) {
    longitude += Number(normalized[6]) * (longitudeSize / 10);
    latitude += Number(normalized[7]) * (latitudeSize / 10);
    longitudeSize /= 10;
    latitudeSize /= 10;
  }
  return [latitude + latitudeSize / 2, longitude + longitudeSize / 2];
}

function getCache() {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) || "{}");
  } catch (error) {
    console.warn("Could not read cached map locations.", error);
    return {};
  }
}

function cacheCoordinates(query, coordinates) {
  const cache = getCache();
  cache[query] = {
    coordinates,
    cachedAt: Date.now(),
  };
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn("Could not cache a map location.", error);
  }
}

function cachedCoordinates(query) {
  const cache = getCache();
  const entry = cache[query];
  if (Array.isArray(entry) && entry.length === 2) return entry;
  if (Array.isArray(entry?.coordinates) &&
      entry.coordinates.length === 2 &&
      Date.now() - Number(entry.cachedAt || 0) < CACHE_TTL_MS) {
    return entry.coordinates;
  }
  return null;
}

async function geocode(query, signal) {
  const cached = cachedCoordinates(query);
  if (cached) return cached;

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal,
  });
  if (!response.ok) throw new Error(`Location lookup failed (${response.status})`);
  const results = await response.json();
  if (!results.length) return null;
  const coordinates = [Number(results[0].lat), Number(results[0].lon)];
  if (!coordinates.every(Number.isFinite)) return null;
  cacheCoordinates(query, coordinates);
  return coordinates;
}

export function targetForQso(qso) {
  if (Object.hasOwn(qso, "mapLocation")) {
    const target = qso.mapLocation;
    if (!target || target.source === "locator") return target;
    return String(target.query || "").split(",").some((part) => part.trim()) &&
      String(qso.city || "").trim()
      ? target
      : null;
  }
  if (qso.gridLocator) {
    return {
      source: "locator",
      locator: qso.gridLocator,
      label: `Locator ${qso.gridLocator.toUpperCase()}`,
    };
  }
  if (qso.city && qso.address &&
      !/^(address not disclosed|not disclosed|undisclosed|withheld|private|not available|n\/a)$/i.test(qso.address.trim())) {
    const query = [qso.address, qso.city, qso.province, qso.postalCode, qso.country]
      .filter(Boolean).join(", ");
    return {
      source: "ISED",
      query,
      label: [qso.city, qso.province, qso.country].filter(Boolean).join(" · "),
    };
  }
  return qso.city
    ? {
      source: "custom",
      query: [qso.city, qso.province, qso.country].filter(Boolean).join(", "),
      label: [qso.city, qso.province, qso.country].filter(Boolean).join(" · "),
    }
    : null;
}

export function filterMapQsos(qsos, filters, now = new Date()) {
  const visible = filterQsos(qsos, filters, now);
  return visible.filter((qso) => {
    if (filters.entryType === "free" && (qso.entryMode || "free") !== "free") return false;
    if (filters.entryType === "net" && qso.entryMode !== "net") return false;
    if (filters.entryType === "heard" && !qso.heardOnly) return false;
    return true;
  });
}

export function chooseInitialMapView(qsos, sessions, now = new Date()) {
  if (filterMapQsos(qsos, { period: "today" }, now).length) {
    return { view: "today", period: "today", session: "" };
  }
  const activeSession = [...sessions]
    .filter((sessionRecord) => sessionRecord.status === "active")
    .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)))[0];
  if (activeSession) {
    return { view: "session", period: "", session: activeSession.id };
  }
  return { view: "history", period: "", session: "" };
}

export function groupMapPoints(points, threshold = 0.04) {
  const groups = [];
  for (const point of points) {
    const group = groups.find((candidate) =>
      Math.abs(candidate.coordinates[0] - point.coordinates[0]) <= threshold &&
      Math.abs(candidate.coordinates[1] - point.coordinates[1]) <= threshold,
    );
    if (group) {
      group.points.push(point);
      const count = group.points.length;
      group.coordinates = [
        (group.coordinates[0] * (count - 1) + point.coordinates[0]) / count,
        (group.coordinates[1] * (count - 1) + point.coordinates[1]) / count,
      ];
    } else {
      groups.push({ coordinates: [...point.coordinates], points: [point] });
    }
  }
  return groups;
}

function popupForGroup(group) {
  const popup = document.createElement("div");
  popup.className = "map-popup";
  const typeCounts = group.points.reduce((counts, { qso }) => {
    const type = qso.heardOnly ? "heard" : (qso.entryMode || "free");
    counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, {});
  const summary = document.createElement("p");
  summary.className = "map-popup-summary";
  summary.textContent = `${group.points.length} contact${group.points.length === 1 ? "" : "s"} · ${Object.entries(typeCounts)
    .map(([type, count]) => `${count} ${type}`)
    .join(" · ")}`;
  popup.append(summary);
  const entries = group.points.length > 8 ? group.points.slice(0, 8) : group.points;
  for (const { qso, target } of entries) {
    const item = document.createElement("section");
    const heading = document.createElement("strong");
    const link = document.createElement("a");
    link.href = `/?qso=${encodeURIComponent(qso.id)}`;
    link.textContent = qso.callsign || "Open entry";
    heading.append(link);
    const details = document.createElement("div");
    details.textContent = [
      target.label || target.query || target.locator,
      [qso.band, qso.radioMode].filter(Boolean).join(" · "),
    ].filter(Boolean).join(" — ");
    item.append(heading, details);
    if (qso.callsign) {
      const operator = document.createElement("a");
      operator.href = `/directory?callsign=${encodeURIComponent(qso.callsign)}`;
      operator.textContent = "Operator details";
      operator.className = "map-popup-operator";
      item.append(operator);
    }
    popup.append(item);
  }
  if (group.points.length > entries.length) {
    const more = document.createElement("p");
    more.textContent = `${group.points.length - entries.length} more contacts at this location`;
    popup.append(more);
  }
  return popup;
}

function markerIcon(L, count) {
  return L.divIcon({
    className: "checkin-map-marker",
    html: `<span>${count}</span>`,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
}

export function locationUnavailable(qso, target, errorType = "") {
  if (!target) {
    return {
      qso,
      code: "missing",
      reason: "No locator or usable location was saved.",
      action: "Add a locator or city in the QSO.",
    };
  }
  if (target.source === "locator" && !maidenheadToCoordinates(target.locator)) {
    return {
      qso,
      code: "invalid-locator",
      reason: `The locator “${target.locator || ""}” is not valid.`,
      action: "Correct the locator in the QSO.",
    };
  }
  if (errorType === "unavailable") {
    return {
      qso,
      code: "geocode-unavailable",
      reason: "The external location service is unavailable.",
      action: "Try again later or add a Maidenhead locator.",
    };
  }
  return {
    qso,
    code: "unresolved",
    reason: "The external location service could not resolve this place.",
    action: "Add a locator or make the saved location more specific.",
  };
}

export async function renderLocationMap(qsos, container, status, options = {}) {
  const version = ++renderVersion;
  const startedAt = performance.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(new DOMException(
    "Location lookup timed out.",
    "TimeoutError",
  )), 8000);
  try {
  const L = await loadLeaflet();
  if (version !== renderVersion) return { mapped: 0, unavailable: [] };
  if (!map) {
    map = L.map(container, {
      bounceAtZoomLimits: false,
      keyboard: true,
      touchZoom: true,
      wheelDebounceTime: 40,
      wheelPxPerZoomLevel: 70,
      zoomDelta: 0.5,
      zoomSnap: 0.5,
    }).setView([47, -72], 4);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 18,
    }).addTo(map);
    markerLayer = L.featureGroup().addTo(map);
    routeLayer = L.featureGroup().addTo(map);
    stationLayer = L.featureGroup().addTo(map);
    resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    resizeObserver.observe(container);
  } else {
    markerLayer.clearLayers();
    routeLayer.clearLayers();
    stationLayer.clearLayers();
  }

  const mappable = qsos.map((qso) => ({ qso, target: targetForQso(qso) }))
    .filter(({ target }) => target);
  const unavailable = qsos
    .filter((qso) => !targetForQso(qso))
    .map((qso) => locationUnavailable(qso, null));
  const points = [];
  let previousUncachedQueryAt = 0;

  for (const { qso, target } of mappable) {
    if (version !== renderVersion) return { mapped: 0, unavailable: [] };
    let coordinates;
    if (target.source === "locator") {
      coordinates = maidenheadToCoordinates(target.locator);
    } else {
      if (!cachedCoordinates(target.query)) {
        const wait = Math.max(0, 1050 - (Date.now() - previousUncachedQueryAt));
        if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
        previousUncachedQueryAt = Date.now();
      }
      try {
        const geocodeStartedAt = performance.now();
        try {
          coordinates = await geocode(target.query, controller.signal);
        } finally {
          recordPerformance("geocode", "map", performance.now() - geocodeStartedAt);
        }
      } catch (error) {
        console.warn(`Could not map ${qso.callsign || "an open entry"}.`, error);
        unavailable.push(locationUnavailable(qso, target, "unavailable"));
        continue;
      }
    }
    if (!coordinates) {
      unavailable.push(locationUnavailable(qso, target));
      continue;
    }
    points.push({ qso, target, coordinates });
    status.textContent = `${points.length} mapped · ${mappable.length - points.length} pending`;
  }
  if (version !== renderVersion) return { mapped: 0, unavailable: [] };

  const groups = groupMapPoints(points);
  markerByQso = new Map();
  for (const group of groups) {
    const types = [...new Set(group.points.map(({ qso }) =>
      qso.heardOnly ? "heard" : (qso.entryMode || "free"),
    ))].join(", ");
    const marker = L.marker(group.coordinates, {
      icon: markerIcon(L, group.points.length),
      title: group.points.length === 1
        ? group.points[0].qso.callsign || "Open entry"
        : `${group.points.length} nearby ${types} contacts`,
    }).addTo(markerLayer).bindPopup(popupForGroup(group));
    group.points.forEach((point) => markerByQso.set(point.qso.id, marker));
  }

  const stationCoordinates = maidenheadToCoordinates(options.localLocator);
  if (stationCoordinates) {
    const mapAccent = getComputedStyle(document.documentElement)
      .getPropertyValue("--orange")
      .trim();
    L.circleMarker(stationCoordinates, {
      radius: 8,
      color: mapAccent,
      weight: 3,
      fillColor: getComputedStyle(document.documentElement)
        .getPropertyValue("--surface")
        .trim(),
      fillOpacity: 1,
    }).addTo(stationLayer).bindPopup(`Your station · ${String(options.localLocator).toUpperCase()}`);
    for (const group of groups) {
      L.polyline([stationCoordinates, group.coordinates], {
        color: mapAccent,
        weight: 1.25,
        opacity: 0.58,
        dashArray: "4 6",
      }).addTo(routeLayer);
    }
  }

  const focusedId = options.focusQso
    ? options.focusQso
    : [...points].find(({ qso }) =>
      options.focusCallsign &&
      qso.callsign.toUpperCase() === options.focusCallsign.toUpperCase(),
    )?.qso.id;
  if (focusedId) {
    const marker = markerByQso.get(focusedId);
    map.setView(marker.getLatLng(), 8);
    marker.openPopup();
  } else if (markerLayer.getLayers().length || stationLayer.getLayers().length) {
    const allLayers = [markerLayer, stationLayer];
    const bounds = L.featureGroup(allLayers.flatMap((layer) => layer.getLayers())).getBounds();
    map.fitBounds(bounds, { padding: [34, 34], maxZoom: 11 });
  } else {
    map.setView([47, -72], 4);
  }

  const suffix = unavailable.length
    ? ` · ${unavailable.length} not placed`
    : "";
  status.textContent = `${points.length} mapped${points.length === 1 ? "" : " contacts"} · ${groups.length} location${groups.length === 1 ? "" : "s"}${suffix}`;
  map.invalidateSize({ pan: false });
  return { mapped: points.length, unavailable, contacts: points, groups };
  } finally {
    clearTimeout(timeout);
    recordPerformance("render", "map", performance.now() - startedAt);
  }
}

export function focusMapQso(id) {
  const marker = markerByQso.get(id);
  if (!map || !marker) return false;
  map.setView(marker.getLatLng(), Math.max(map.getZoom(), 8));
  marker.openPopup();
  return true;
}
