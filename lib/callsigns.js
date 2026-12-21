import { contactFromISED } from "./database.js";

const DEFAULT_BASE_URL = "https://callsigns.k8s.muskegg.com/api/";

function apiUrl(path) {
  const configured = process.env.CALLSIGNS_API_BASE || DEFAULT_BASE_URL;
  const base = configured.endsWith("/") ? configured : `${configured}/`;
  return new URL(path, base);
}

async function request(url, timeoutMs = 5000) {
  const response = await fetch(url, {
    headers: { accept: "application/json" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const suffix = response.status === 404 ? " not found" : ` (${response.status})`;
    const error = new Error(`Callsign API${suffix}`);
    error.status = response.status;
    throw error;
  }
  return response.json();
}

export async function searchCallsigns(query, limit = 8) {
  const url = apiUrl("v1/callsigns");
  url.searchParams.set("callsign", query);
  url.searchParams.set("limit", String(limit));
  const result = await request(url);
  return result.records.map(contactFromISED);
}

export async function lookupCallsign(callsign) {
  const url = apiUrl(`v1/callsigns/${encodeURIComponent(callsign)}`);
  try {
    return contactFromISED(await request(url));
  } catch (error) {
    if (error.status === 404) return null;
    throw error;
  }
}
