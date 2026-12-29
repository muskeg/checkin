import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chooseInitialMapView,
  filterMapQsos,
  groupMapPoints,
  locationUnavailable,
  maidenheadToCoordinates,
  targetForQso,
} from "../public/map.js";

test("initial map view chooses today's contacts before active sessions and history", () => {
  const today = new Date(2026, 11, 28, 18);
  const todayQso = {
    id: "today",
    occurredAt: "2026-12-28T14:00:00.000Z",
  };
  const oldQso = {
    id: "old",
    occurredAt: "2026-12-20T14:00:00.000Z",
    netSessionId: "active",
  };
  const sessions = [{ id: "active", status: "active", startedAt: "2026-12-20T12:00:00.000Z" }];

  assert.deepEqual(chooseInitialMapView([], sessions, today), {
    view: "session",
    period: "",
    session: "active",
  });
  assert.equal(chooseInitialMapView([todayQso, oldQso], sessions, today).view, "today");
  assert.equal(chooseInitialMapView([oldQso], [], today).view, "history");
});

test("location failures identify the cause and next correction", () => {
  const qso = { id: "qso" };
  assert.equal(locationUnavailable(qso, null).code, "missing");
  assert.equal(locationUnavailable(qso, {
    source: "locator",
    locator: "invalid",
  }).code, "invalid-locator");
  assert.equal(locationUnavailable(qso, {
    source: "custom",
    query: "Unknown place",
  }, "unavailable").code, "geocode-unavailable");
  assert.equal(locationUnavailable(qso, {
    source: "custom",
    query: "Unknown place",
  }).code, "unresolved");
});

test("Maidenhead locators produce their square's center coordinates", () => {
  assert.deepEqual(maidenheadToCoordinates("JJ00aa"), [
    0.020833333333333332,
    0.041666666666666664,
  ]);
  assert.equal(maidenheadToCoordinates("invalid"), null);
});

test("map targets require a city for address-based locations", () => {
  assert.equal(targetForQso({
    province: "NS",
    address: "123 Main Street",
  }), null);
  assert.equal(targetForQso({
    province: "NS",
    city: "",
    mapLocation: { source: "custom", query: "NS, Canada", label: "NS · Canada" },
  }), null);
  assert.deepEqual(targetForQso({
    city: "Halifax",
    mapLocation: { source: "custom", query: "Halifax, NS", label: "Halifax · NS" },
  }), {
    source: "custom",
    query: "Halifax, NS",
    label: "Halifax · NS",
  });
});

test("map filters combine the logbook filters with entry type", () => {
  const records = [
    {
      id: "free",
      callsign: "VA1AA",
      occurredAt: "2026-12-28T14:00:00.000Z",
      entryMode: "free",
      band: "20m",
      radioMode: "SSB",
    },
    {
      id: "net",
      callsign: "VA1BB",
      occurredAt: "2026-12-28T15:00:00.000Z",
      entryMode: "net",
      netSessionId: "session-1",
      band: "2m",
      radioMode: "FM",
    },
  ];
  const now = new Date(2026, 11, 28, 18);

  assert.deepEqual(filterMapQsos(records, {
    period: "today",
    band: "2m",
    entryType: "net",
  }, now).map(({ id }) => id), ["net"]);
  assert.deepEqual(filterMapQsos(records, {
    session: "session-1",
  }, now).map(({ id }) => id), ["net"]);
  assert.deepEqual(filterMapQsos(records, {
    entryType: "free",
  }, now).map(({ id }) => id), ["free"]);
});

test("nearby map points are grouped while distant points stay separate", () => {
  const groups = groupMapPoints([
    { qso: { id: "1" }, coordinates: [45.1, -63.1] },
    { qso: { id: "2" }, coordinates: [45.12, -63.12] },
    { qso: { id: "3" }, coordinates: [46, -70] },
  ]);

  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0].points.map(({ qso }) => qso.id), ["1", "2"]);
  assert.deepEqual(groups[1].points.map(({ qso }) => qso.id), ["3"]);
});
