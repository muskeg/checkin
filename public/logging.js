export const TIME_ZONES = ["local", "utc"];

function pad(value) {
  return String(value).padStart(2, "0");
}

export function dateTimeInputValue(date = new Date(), zone = "local") {
  const utc = zone === "utc";
  const year = utc ? date.getUTCFullYear() : date.getFullYear();
  const month = (utc ? date.getUTCMonth() : date.getMonth()) + 1;
  const day = utc ? date.getUTCDate() : date.getDate();
  const hours = utc ? date.getUTCHours() : date.getHours();
  const minutes = utc ? date.getUTCMinutes() : date.getMinutes();
  return `${year}-${pad(month)}-${pad(day)}T${pad(hours)}:${pad(minutes)}`;
}

export function dateTimeInputToIso(value, zone = "local") {
  if (!value) throw new TypeError("A timestamp is required");
  const normalized = zone === "utc" && !/[zZ]|[+-]\d\d:\d\d$/.test(value)
    ? `${value}Z`
    : value;
  const date = new Date(normalized);
  if (Number.isNaN(date.getTime())) throw new TypeError("The timestamp is invalid");
  return date.toISOString();
}

export function signalReportDefaults(mode, configured = {}) {
  const sent = String(configured.rstSent || "").trim();
  const received = String(configured.rstReceived || "").trim();
  const normalizedMode = String(mode || "").trim().toUpperCase();
  const digital = ["FT", "PSK", "RTTY", "JS8", "MSK", "Q65"].some((prefix) =>
    normalizedMode.startsWith(prefix),
  );
  const fallback = digital
    ? { rstSent: "-10", rstReceived: "-10" }
    : normalizedMode === "CW"
      ? { rstSent: "599", rstReceived: "599" }
      : { rstSent: "59", rstReceived: "59" };
  return {
    rstSent: sent || fallback.rstSent,
    rstReceived: received || fallback.rstReceived,
  };
}

export function formatLocalAndUtc(timestamp, locale) {
  const date = new Date(timestamp);
  const localZone = Intl.DateTimeFormat(locale, {
    timeZoneName: "short",
  }).formatToParts(date).find((part) => part.type === "timeZoneName")?.value || "local";
  const timeOptions = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" };
  return {
    local: new Intl.DateTimeFormat(locale, timeOptions).format(date),
    utc: new Intl.DateTimeFormat(locale, { ...timeOptions, timeZone: "UTC" }).format(date),
    localZone,
  };
}
