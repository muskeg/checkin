export function localDayKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function startOfDay(value) {
  const date = new Date(value);
  date.setHours(0, 0, 0, 0);
  return date;
}

function isThisWeek(value, now) {
  const start = startOfDay(now);
  const day = start.getDay();
  start.setDate(start.getDate() - (day === 0 ? 6 : day - 1));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  const timestamp = new Date(value).getTime();
  return timestamp >= start.getTime() && timestamp < end.getTime();
}

export function filterQsos(qsos, filters, now = new Date()) {
  const query = String(filters.query || "").trim().toLocaleUpperCase();
  const today = localDayKey(now);
  return qsos.filter((qso) => {
    const searchable = [
      qso.callsign,
      qso.name,
      qso.city,
      qso.province,
      qso.country,
      qso.gridLocator,
      qso.frequency,
      qso.band,
      qso.radioMode,
      qso.netName,
      qso.comments,
      qso.power,
      qso.antenna,
    ].map((value) => String(value || "").toLocaleUpperCase());

    if (query && !searchable.some((value) => value.includes(query))) return false;
    if (filters.period === "today" && localDayKey(qso.occurredAt) !== today) return false;
    if (filters.period === "week" && !isThisWeek(qso.occurredAt, now)) return false;
    if (filters.net && qso.entryMode !== "net") return false;
    if (filters.session && qso.netSessionId !== filters.session) return false;
    if (filters.heard && !qso.heardOnly) return false;
    if (filters.band && String(qso.band || "").toLocaleUpperCase() !== filters.band.toLocaleUpperCase()) return false;
    if (filters.mode && String(qso.radioMode || "").toLocaleUpperCase() !== filters.mode.toLocaleUpperCase()) return false;
    return true;
  });
}

export function groupQsosByDate(qsos) {
  const groups = [];
  const byDate = new Map();
  for (const qso of qsos) {
    const key = localDayKey(qso.occurredAt);
    if (!byDate.has(key)) {
      const group = { key, qsos: [] };
      byDate.set(key, group);
      groups.push(group);
    }
    byDate.get(key).qsos.push(qso);
  }
  return groups;
}

export function formatRelativeTime(value, now = new Date()) {
  const timestamp = new Date(value).getTime();
  const difference = now.getTime() - timestamp;
  if (difference < 0 || !Number.isFinite(difference)) return "";
  const minutes = Math.floor(difference / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr${hours === 1 ? "" : "s"} ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days === 1 ? "" : "s"} ago`;
  return "";
}

export function repeatedQsoIds(qsos) {
  const seen = new Set();
  const repeated = new Set();
  const chronological = [...qsos].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  for (const qso of chronological) {
    const callsign = String(qso.callsign || "").trim().toUpperCase();
    if (!callsign) continue;
    if (seen.has(callsign)) repeated.add(qso.id);
    seen.add(callsign);
  }
  return repeated;
}
