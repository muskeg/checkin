import assert from "node:assert/strict";
import { test } from "node:test";
import {
  DEFAULT_PREFERENCES,
  detectMilestones,
  goalProgress,
  normalizePreferences,
  variedSuccessMessage,
} from "../public/personalization.js";

test("preferences are normalized without enabling hidden values", () => {
  const preferences = normalizePreferences({
    theme: "invalid",
    rewardsEnabled: false,
    animationsEnabled: false,
    statistics: { today: false },
    defaults: { rstSent: " 5 7 ", band: "20m", ignored: true },
    timeZone: "utc",
    goals: { daily: -2, weekly: 9999 },
  });

  assert.equal(preferences.theme, "system");
  assert.equal(preferences.timeZone, "utc");
  assert.equal(preferences.rewardsEnabled, false);
  assert.equal(preferences.animationsEnabled, false);
  assert.deepEqual(preferences.statistics, {
    today: false,
    latest: true,
    bands: true,
    reach: true,
  });
  assert.equal(preferences.defaults.rstSent, "5 7");
  assert.equal(preferences.defaults.band, "20m");
  assert.equal(preferences.goals.daily, 0);
  assert.equal(preferences.goals.weekly, 500);
  assert.notEqual(preferences, DEFAULT_PREFERENCES);
});

test("milestones compare the saved contact with all earlier entries", () => {
  const previous = [
    { callsign: "VE3AA", band: "40m", province: "Ontario", country: "Canada" },
  ];
  const qso = {
    callsign: "VA2BB",
    band: "20m",
    province: "Québec",
    country: "Canada",
  };

  assert.deepEqual(
    detectMilestones(previous, qso).map((milestone) => milestone.kind),
    ["band", "province", "operator"],
  );
  assert.equal(detectMilestones(previous, { ...previous[0] }).length, 0);
});

test("milestones include the hundredth contact and an important Net", () => {
  const previous = Array.from({ length: 99 }, (_, index) => ({
    callsign: `VE${index}`,
    band: "20m",
    country: "Canada",
    province: "Ontario",
    netSessionId: index < 9 ? "net-1" : undefined,
  }));
  const kinds = detectMilestones(previous, {
    ...previous[98],
    netSessionId: "net-1",
  }).map((milestone) => milestone.kind);

  assert.deepEqual(kinds, ["hundred", "net"]);
});

test("goal progress uses local day and Monday-based week boundaries", () => {
  const now = new Date(2026, 11, 28, 12);
  const qsos = [
    { occurredAt: new Date(2026, 11, 28, 8).toISOString() },
    { occurredAt: new Date(2026, 11, 27, 18).toISOString() },
  ];

  assert.deepEqual(goalProgress(qsos, { daily: 2, weekly: 3 }, now), [
    { kind: "daily", label: "Today", count: 1, target: 2, percent: 50 },
    { kind: "weekly", label: "This week", count: 1, target: 3, percent: 33 },
  ]);
  assert.deepEqual(goalProgress(qsos, { daily: 0, weekly: 0 }, now), []);
});

test("success messages are varied but deterministic for the same contact", () => {
  const qso = { callsign: "VE9AA", occurredAt: "2026-12-28T12:00:00.000Z" };
  const message = variedSuccessMessage(qso);
  assert.match(message, /^VE9AA — /);
  assert.equal(variedSuccessMessage(qso), message);
});
