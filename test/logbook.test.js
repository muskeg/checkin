import assert from "node:assert/strict";
import { test } from "node:test";
import {
  filterQsos,
  formatRelativeTime,
  groupQsosByDate,
  repeatedQsoIds,
} from "../public/logbook.js";

const records = [
  {
    id: "1",
    callsign: "VA1AA",
    occurredAt: new Date(2026, 11, 28, 8).toISOString(),
    band: "20m",
    radioMode: "SSB",
    entryMode: "free",
    comments: "Winter net",
  },
  {
    id: "2",
    callsign: "VA1AA",
    occurredAt: new Date(2026, 11, 28, 9).toISOString(),
    band: "2m",
    radioMode: "FM",
    entryMode: "net",
    netName: "Monday net",
  },
  {
    id: "3",
    callsign: "VE3BB",
    occurredAt: new Date(2026, 11, 28, 7).toISOString(),
    band: "40m",
    radioMode: "FT8",
    entryMode: "free",
    heardOnly: true,
  },
  {
    id: "4",
    callsign: "VO1CC",
    occurredAt: new Date(2026, 11, 20, 11).toISOString(),
    band: "20m",
    radioMode: "CW",
    entryMode: "free",
  },
];

test("logbook search and filters combine locally", () => {
  const now = new Date(2026, 11, 28, 12);
  assert.deepEqual(filterQsos(records, {
    query: "winter",
  }, now).map(({ id }) => id), ["1"]);
  assert.deepEqual(filterQsos(records, {
    period: "today",
    net: true,
    band: "2M",
    mode: "fm",
  }, now).map(({ id }) => id), ["2"]);
  assert.deepEqual(filterQsos(records, {
    period: "week",
    heard: true,
  }, now).map(({ id }) => id), ["3"]);
  assert.deepEqual(filterQsos(records.map((record) => ({
    ...record,
    netSessionId: record.id === "2" ? "session-1" : undefined,
  })), {
    session: "session-1",
  }, now).map(({ id }) => id), ["2"]);
});

test("logbook entries are grouped in local date order", () => {
  assert.deepEqual(groupQsosByDate(records).map((group) => group.qsos.length), [3, 1]);
});

test("relative times cover recent contacts and ignore older entries", () => {
  const now = new Date(2026, 11, 28, 12);
  assert.equal(formatRelativeTime(new Date(2026, 11, 28, 11, 57), now), "3 min ago");
  assert.equal(formatRelativeTime(new Date(2026, 11, 28, 10), now), "2 hrs ago");
  assert.equal(formatRelativeTime(new Date(2026, 11, 20), now), "");
});

test("only subsequent contacts with a known callsign are marked repeated", () => {
  assert.deepEqual([...repeatedQsoIds(records)], ["2"]);
});
