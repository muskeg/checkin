import { contactFromISED } from "./database.js";

const DEFAULT_BASE_URL = "https://callsigns.k8s.muskegg.com/api/";
const CACHE_TTL_MS = 5 * 60_000;
const CACHE_LIMIT = 200;
const cache = new Map();

function readCache(key) {
  const entry = cache.get(key);
  if (!entry || entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, entry);
  return structuredClone(entry.value);
}

function writeCache(key, value) {
  cache.delete(key);
  cache.set(key, {
    expiresAt: Date.now() + CACHE_TTL_MS,
    value: structuredClone(value),
  });
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return structuredClone(value);
}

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

export async function searchCallsigns(query, limit = 8, { timeoutMs = 3500 } = {}) {
  const { records } = await searchCallsignRecords(query, limit, { timeoutMs });
  return records;
}

export async function searchCallsignRecords(query, limit = 50, { timeoutMs = 3500 } = {}) {
  const normalizedQuery = query.trim().toUpperCase();
  const cacheKey = `search:${normalizedQuery}:${limit}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;
  const url = apiUrl("v1/callsigns");
  url.searchParams.set("callsign", normalizedQuery);
  url.searchParams.set("limit", String(limit));
  const result = await request(url, timeoutMs);
  return writeCache(cacheKey, {
    records: Array.isArray(result.records) ? result.records.map(contactFromISED) : [],
    total: Number.isInteger(result.total) ? result.total : 0,
    limit: Number.isInteger(result.limit) ? result.limit : limit,
    offset: Number.isInteger(result.offset) ? result.offset : 0,
  });
}

export async function lookupCallsign(callsign, { timeoutMs = 2500 } = {}) {
  const normalized = callsign.trim().toUpperCase();
  const cacheKey = `lookup:${normalized}`;
  const cached = readCache(cacheKey);
  if (cached) return cached;
  const url = apiUrl(`v1/callsigns/${encodeURIComponent(normalized)}`);
  try {
    return writeCache(cacheKey, contactFromISED(await request(url, timeoutMs)));
  } catch (error) {
    if (error.status === 404) return writeCache(cacheKey, null);
    throw error;
  }
}
