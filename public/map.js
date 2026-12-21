const LEAFLET_CSS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css";
const LEAFLET_JS = "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js";
const CACHE_KEY = "checkin-map-geocodes";

let map;
let markerLayer;
let renderVersion = 0;
let leafletPromise;
let resizeObserver;

function loadLeaflet() {
  if (window.L) return Promise.resolve(window.L);
  if (leafletPromise) return leafletPromise;
  leafletPromise = new Promise((resolve, reject) => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = LEAFLET_CSS;
    document.head.append(link);

    const script = document.createElement("script");
    script.src = LEAFLET_JS;
    script.onload = () => resolve(window.L);
    script.onerror = () => reject(new Error("Map library could not be loaded."));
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
  cache[query] = coordinates;
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
  } catch (error) {
    console.warn("Could not cache a map location.", error);
  }
}

async function geocode(query) {
  const cache = getCache();
  if (Array.isArray(cache[query]) && cache[query].length === 2) return cache[query];

  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("q", query);
  const response = await fetch(url, { headers: { accept: "application/json" } });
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
    return { source: "locator", locator: qso.gridLocator, label: `Locator ${qso.gridLocator.toUpperCase()}` };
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
  return null;
}

function addMarker(qso, target, coordinates) {
  const popup = document.createElement("div");
  const callsign = document.createElement("strong");
  callsign.textContent = qso.callsign || "Open entry";
  const label = document.createElement("div");
  label.textContent = target.label || target.query || target.locator || "";
  popup.append(callsign, label);

  window.L.marker(coordinates).addTo(markerLayer).bindPopup(popup);
}

export async function renderLocationMap(qsos, container, status) {
  const version = ++renderVersion;
  try {
    const L = await loadLeaflet();
    if (version !== renderVersion) return;
    if (!map) {
      map = L.map(container, {
        bounceAtZoomLimits: false,
        dragging: true,
        doubleClickZoom: true,
        keyboard: true,
        scrollWheelZoom: true,
        touchZoom: true,
        wheelDebounceTime: 40,
        wheelPxPerZoomLevel: 70,
        zoomControl: true,
        zoomDelta: 0.5,
        zoomSnap: 0.5,
      }).setView([47, -72], 4);
      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap contributors",
        maxZoom: 18,
      }).addTo(map);
      markerLayer = L.featureGroup().addTo(map);

      resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: false }));
      resizeObserver.observe(container);
    } else {
      markerLayer.clearLayers();
    }

    const mappable = qsos.map((qso) => ({ qso, target: targetForQso(qso) }))
      .filter(({ target }) => target);
    let unavailable = qsos.length - mappable.length;
    let previousUncachedQueryAt = 0;

    for (const { qso, target } of mappable) {
      if (version !== renderVersion) return;
      let coordinates;
      if (target.source === "locator") {
        coordinates = maidenheadToCoordinates(target.locator);
      } else {
        const cache = getCache();
        if (!cache[target.query]) {
          const wait = Math.max(0, 1050 - (Date.now() - previousUncachedQueryAt));
          if (wait) await new Promise((resolve) => setTimeout(resolve, wait));
          previousUncachedQueryAt = Date.now();
        }
        try {
          coordinates = await geocode(target.query);
        } catch (error) {
          console.warn(`Could not map ${qso.callsign || "an open entry"}.`, error);
          unavailable += 1;
          continue;
        }
      }
      if (!coordinates) {
        unavailable += 1;
        continue;
      }
      addMarker(qso, target, coordinates);
      status.textContent = `${markerLayer.getLayers().length} mapped · ${mappable.length - markerLayer.getLayers().length} pending`;
    }

    if (markerLayer.getLayers().length) {
      map.fitBounds(markerLayer.getBounds(), { padding: [34, 34], maxZoom: 11 });
      status.textContent = `${markerLayer.getLayers().length} location${markerLayer.getLayers().length === 1 ? "" : "s"}`;
      if (unavailable) status.textContent += ` · ${unavailable} without a mappable location`;
    } else {
      map.setView([47, -72], 4);
      status.textContent = unavailable
        ? `${unavailable} entr${unavailable === 1 ? "y has" : "ies have"} no mappable location`
        : "No locations to map yet";
    }
    map.invalidateSize({ pan: false });
  } catch (error) {
    console.error(error);
    status.textContent = "The map is temporarily unavailable.";
  }
}
