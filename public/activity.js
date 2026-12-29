function localDateKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function unique(values) {
  return [...new Set(values.filter(Boolean))];
}

export function summarizeActivity(qsos, now = new Date()) {
  const todayKey = localDateKey(now);
  const today = qsos.filter((qso) => localDateKey(qso.occurredAt) === todayKey);
  const latest = [...qsos].sort((a, b) =>
    new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  )[0] || null;
  const bands = unique(today.map((qso) => String(qso.band || "").trim().toUpperCase()));
  const reach = unique(today.map((qso) => {
    const country = String(qso.country || "").trim();
    const region = String(qso.province || "").trim();
    if (region && country) return `${region} · ${country}`;
    return region || country;
  }));

  return { todayCount: today.length, latest, bands, reach };
}

export function signalCategory(band) {
  const normalized = String(band || "").trim().toLowerCase();
  if (!normalized) return "neutral";
  if (normalized === "6m" || normalized === "4m" || normalized === "2m" ||
    normalized.includes("70cm") || normalized.includes("23cm")) {
    return "vhf";
  }
  return /^\d+(m|cm)$/.test(normalized) ? "hf" : "neutral";
}

export function modeCategory(mode) {
  const normalized = String(mode || "").trim().toUpperCase();
  return ["FT8", "FT4", "RTTY", "PSK", "JS8", "MSK144", "Q65", "D-STAR", "DMR", "C4FM"]
    .some((value) => normalized.includes(value))
    ? "digital"
    : "voice";
}
