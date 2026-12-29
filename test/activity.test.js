import assert from "node:assert/strict";
import { test } from "node:test";
import { modeCategory, signalCategory, summarizeActivity } from "../public/activity.js";

test("activity summary only counts today's bands and reach but keeps the latest contact", () => {
  const qsos = [
    {
      occurredAt: new Date(2026, 11, 28, 8, 30).toISOString(),
      callsign: "VA1AA",
      band: "20m",
      province: "NS",
      country: "Canada",
    },
    {
      occurredAt: new Date(2026, 11, 28, 9, 15).toISOString(),
      callsign: "VE3BB",
      band: "2m",
      province: "ON",
      country: "Canada",
    },
    {
      occurredAt: new Date(2026, 11, 27, 23, 45).toISOString(),
      callsign: "VO1CC",
      band: "40m",
      country: "Canada",
    },
  ];

  const activity = summarizeActivity(qsos, new Date(2026, 11, 28, 12));

  assert.equal(activity.todayCount, 2);
  assert.equal(activity.latest.callsign, "VE3BB");
  assert.deepEqual(activity.bands, ["20M", "2M"]);
  assert.deepEqual(activity.reach, ["NS · Canada", "ON · Canada"]);
});

test("activity summaries tolerate an empty logbook", () => {
  assert.deepEqual(summarizeActivity([], new Date(2026, 11, 28)), {
    todayCount: 0,
    latest: null,
    bands: [],
    reach: [],
  });
});

test("signal and mode categories map radio values to the visual palette", () => {
  assert.equal(signalCategory("20m"), "hf");
  assert.equal(signalCategory("2m"), "vhf");
  assert.equal(signalCategory("70cm"), "vhf");
  assert.equal(signalCategory(""), "neutral");
  assert.equal(modeCategory("FT8"), "digital");
  assert.equal(modeCategory("DMR"), "digital");
  assert.equal(modeCategory("SSB"), "voice");
});
