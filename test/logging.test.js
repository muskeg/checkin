import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dateTimeInputToIso,
  dateTimeInputValue,
  formatLocalAndUtc,
  signalReportDefaults,
} from "../public/logging.js";

test("timestamp inputs use the selected local or UTC wall clock", () => {
  const instant = new Date("2026-12-28T23:47:00.000Z");

  assert.equal(dateTimeInputValue(instant, "utc"), "2026-12-28T23:47");
  assert.equal(dateTimeInputToIso("2026-12-28T23:47", "utc"), instant.toISOString());
});

test("timestamp conversion preserves the local instant", () => {
  const local = dateTimeInputValue(new Date("2026-12-28T23:47:00.000Z"), "local");
  const roundTrip = dateTimeInputToIso(local, "local");

  assert.equal(roundTrip, "2026-12-28T23:47:00.000Z");
});

test("signal defaults follow the selected radio mode but preserve configured values", () => {
  assert.deepEqual(signalReportDefaults("CW"), { rstSent: "599", rstReceived: "599" });
  assert.deepEqual(signalReportDefaults("FT8"), { rstSent: "-10", rstReceived: "-10" });
  assert.deepEqual(signalReportDefaults("FM"), { rstSent: "59", rstReceived: "59" });
  assert.deepEqual(signalReportDefaults("SSB", { rstSent: "57" }), {
    rstSent: "57",
    rstReceived: "59",
  });
});

test("radio and local time are formatted separately", () => {
  const formatted = formatLocalAndUtc("2026-12-28T23:47:00.000Z", "en-CA");

  assert.equal(formatted.utc, "23:47");
  assert.match(formatted.localZone, /.+/);
});
