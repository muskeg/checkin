export const PREFERENCES_KEY = "checkin-preferences";
export const LEGACY_THEME_KEY = "checkin-theme";
export const IMPORTANT_NET_SIZE = 10;

export const DEFAULT_PREFERENCES = {
  theme: "system",
  timeZone: "local",
  rewardsEnabled: true,
  animationsEnabled: true,
  statistics: {
    today: true,
    latest: true,
    bands: true,
    reach: true,
  },
  defaults: {
    rstSent: "",
    rstReceived: "",
    band: "",
    radioMode: "",
  },
  goals: {
    daily: 0,
    weekly: 0,
  },
};

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function nonNegativeInteger(value, maximum = 500) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? Math.min(maximum, Math.max(0, parsed)) : 0;
}

export function normalizePreferences(input = {}) {
  const source = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const statistics = source.statistics && typeof source.statistics === "object"
    ? source.statistics
    : {};
  const defaults = source.defaults && typeof source.defaults === "object"
    ? source.defaults
    : {};
  const goals = source.goals && typeof source.goals === "object" ? source.goals : {};
  return {
    theme: ["system", "light", "dark"].includes(source.theme)
      ? source.theme
      : DEFAULT_PREFERENCES.theme,
    timeZone: ["local", "utc"].includes(source.timeZone)
      ? source.timeZone
      : DEFAULT_PREFERENCES.timeZone,
    rewardsEnabled: source.rewardsEnabled !== false,
    animationsEnabled: source.animationsEnabled !== false,
    statistics: Object.fromEntries(
      Object.keys(DEFAULT_PREFERENCES.statistics).map((key) => [
        key,
        statistics[key] !== false,
      ]),
    ),
    defaults: {
      rstSent: text(defaults.rstSent),
      rstReceived: text(defaults.rstReceived),
      band: text(defaults.band),
      radioMode: text(defaults.radioMode),
    },
    goals: {
      daily: nonNegativeInteger(goals.daily),
      weekly: nonNegativeInteger(goals.weekly),
    },
  };
}

export function loadPreferences(storage = globalThis.localStorage) {
  if (!storage) return normalizePreferences();
  let preferences;
  try {
    preferences = normalizePreferences(JSON.parse(storage.getItem(PREFERENCES_KEY) || "{}"));
  } catch (error) {
    console.warn("Checkin preferences could not be restored.", error);
    preferences = normalizePreferences();
  }
  const legacyTheme = storage.getItem(LEGACY_THEME_KEY);
  return legacyTheme === "light" || legacyTheme === "dark"
    ? { ...preferences, theme: legacyTheme }
    : preferences;
}

export function savePreferences(preferences, storage = globalThis.localStorage) {
  const normalized = normalizePreferences(preferences);
  storage.setItem(PREFERENCES_KEY, JSON.stringify(normalized));
  if (normalized.theme === "system") storage.removeItem(LEGACY_THEME_KEY);
  else storage.setItem(LEGACY_THEME_KEY, normalized.theme);
  return normalized;
}

export function resolvedTheme(theme, darkMode = globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches) {
  return theme === "light" || theme === "dark"
    ? theme
    : darkMode ? "dark" : "light";
}

function normalized(value) {
  return text(value).toLocaleUpperCase();
}

export function detectMilestones(previousQsos, qso) {
  const previous = Array.isArray(previousQsos) ? previousQsos : [];
  const milestones = [];
  const band = normalized(qso.band);
  const callsign = normalized(qso.callsign);
  const country = normalized(qso.country);
  const province = normalized(qso.province);

  if (band && !previous.some((entry) => normalized(entry.band) === band)) {
    milestones.push({
      kind: "band",
      title: `First contact on ${band}`,
      detail: "A new band joins the log.",
    });
  }
  if (country && !previous.some((entry) => normalized(entry.country) === country)) {
    milestones.push({
      kind: "country",
      title: `New country: ${text(qso.country)}`,
      detail: "Your logged reach just grew.",
    });
  }
  if (province && !previous.some((entry) =>
    normalized(entry.province) === province &&
    (!country || normalized(entry.country) === country)
  )) {
    milestones.push({
      kind: "province",
      title: `New province or state: ${text(qso.province)}`,
      detail: "Another region is on the air.",
    });
  }
  if (callsign && !previous.some((entry) => normalized(entry.callsign) === callsign)) {
    milestones.push({
      kind: "operator",
      title: `First contact with ${callsign}`,
      detail: "A new operator has been added to your history.",
    });
  }
  if (previous.length + 1 === 100) {
    milestones.push({
      kind: "hundred",
      title: "100 contacts logged",
      detail: "A century of contacts, one check-in at a time.",
    });
  }
  if (qso.netSessionId) {
    const netCount = previous.filter((entry) => entry.netSessionId === qso.netSessionId).length + 1;
    if (netCount === IMPORTANT_NET_SIZE) {
      milestones.push({
        kind: "net",
        title: `${IMPORTANT_NET_SIZE} check-ins in this Net`,
        detail: "A strong session is in the books.",
      });
    }
  }
  return milestones;
}

export function variedSuccessMessage(qso) {
  const messages = [
    "Contact logged. The next station is ready.",
    "Checked in and stored locally.",
    "Another signal in the logbook.",
    "That one is in the books.",
  ];
  const seed = `${qso.callsign || ""}${qso.occurredAt || ""}`;
  const index = [...seed].reduce((total, character) => total + character.charCodeAt(0), 0)
    % messages.length;
  const subject = text(qso.callsign) || "Timestamp";
  return `${subject} — ${messages[index]}`;
}

function localDayKey(value) {
  const date = value instanceof Date ? value : new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function startOfWeek(now) {
  const start = new Date(now);
  const day = (start.getDay() + 6) % 7;
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - day);
  return start;
}

export function goalProgress(qsos, goals, now = new Date()) {
  const today = localDayKey(now);
  const weekStart = startOfWeek(now).getTime();
  const entries = Array.isArray(qsos) ? qsos : [];
  const dailyCount = entries.filter((qso) => localDayKey(qso.occurredAt) === today).length;
  const weeklyCount = entries.filter((qso) => {
    const time = Date.parse(qso.occurredAt);
    return Number.isFinite(time) && time >= weekStart && time <= now.getTime();
  }).length;
  return [
    goals.daily > 0
      ? { kind: "daily", label: "Today", count: dailyCount, target: goals.daily }
      : null,
    goals.weekly > 0
      ? { kind: "weekly", label: "This week", count: weeklyCount, target: goals.weekly }
      : null,
  ].filter(Boolean).map((goal) => ({
    ...goal,
    percent: Math.min(100, Math.round((goal.count / goal.target) * 100)),
  }));
}
