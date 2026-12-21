import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Database, contactFromISED, mergeContactWithISED } from "../lib/database.js";
import { resolveMapLocation } from "../lib/locations.js";

const directories = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function testDatabase() {
  const directory = mkdtempSync(join(tmpdir(), "checkin-test-"));
  directories.push(directory);
  return new Database(join(directory, "checkin.json"));
}

test("a timestamp is sufficient to create a QSO", () => {
  const database = testDatabase();
  const qso = database.createQso({ occurredAt: "2026-12-21T01:30:00.000Z" });

  assert.equal(qso.callsign, "");
  assert.equal(qso.contactId, null);
  assert.deepEqual(database.listContacts(), []);
  assert.equal(database.listQsos().length, 1);
});

test("contacts are upserted case-insensitively without QSO data leaking in", () => {
  const database = testDatabase();
  database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "va1aa",
    name: "A. Operator",
    frequency: "14.205 MHz",
    comments: "Strong signal",
  });
  database.createQso({
    occurredAt: "2026-12-21T01:45:00.000Z",
    callsign: "VA1AA",
    city: "Halifax",
  });

  const contacts = database.listContacts();
  assert.equal(contacts.length, 1);
  assert.equal(contacts[0].callsign, "VA1AA");
  assert.equal(contacts[0].name, "A. Operator");
  assert.equal(contacts[0].city, "Halifax");
  assert.equal("frequency" in contacts[0], false);
  assert.equal("comments" in contacts[0], false);
});

test("an invalid or absent timestamp is rejected", () => {
  const database = testDatabase();
  assert.throws(() => database.createQso({}), /valid timestamp/);
  assert.throws(() => database.createQso({ occurredAt: "not-a-date" }), /valid timestamp/);
});

test("ISED records are converted into contact fields", () => {
  assert.deepEqual(
    contactFromISED({
      callsign: "va1aa",
      first_name: "Alex",
      surname: "Operator",
      city: "Halifax",
      province: "NS",
      postal_code: "B3H 1A1",
      club_name: "Halifax ARC",
    }),
    {
      callsign: "VA1AA",
      firstName: "Alex",
      surname: "Operator",
      name: "Alex Operator",
      address: "",
      city: "Halifax",
      province: "NS",
      postalCode: "B3H 1A1",
      clubName: "Halifax ARC",
      country: "Canada",
    },
  );
});

test("ISED contact details override custom values but preserve personal notes", () => {
  const merged = mergeContactWithISED({
    callsign: "VA1AA",
    name: "Custom Name",
    city: "Custom City",
    gridLocator: "FN85",
    personalNotes: "Met at the winter net",
  }, {
    callsign: "VA1AA",
    name: "Official Name",
    city: "Halifax",
    province: "NS",
    country: "Canada",
  });

  assert.equal(merged.name, "Official Name");
  assert.equal(merged.city, "Halifax");
  assert.equal(merged.province, "NS");
  assert.equal(merged.gridLocator, "FN85");
  assert.equal(merged.personalNotes, "Met at the winter net");
});

test("contact notes can be saved, cleared, and are kept across contact updates", () => {
  const database = testDatabase();
  database.upsertContact({ callsign: "VA1AA", name: "Official Name" });
  database.updateContactNotes("va1aa", "Prefers CW");
  database.upsertContact({ callsign: "VA1AA", city: "Halifax" });

  assert.equal(database.findContact("VA1AA").personalNotes, "Prefers CW");
  database.updateContactNotes("VA1AA", "");
  assert.equal(database.findContact("VA1AA").personalNotes, undefined);
});

test("deleting a contact removes all of its QSO logs", () => {
  const database = testDatabase();
  const first = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
  });
  database.createQso({
    occurredAt: "2026-12-21T01:45:00.000Z",
    callsign: "va1aa",
  });
  const other = database.createQso({
    occurredAt: "2026-12-21T02:00:00.000Z",
    callsign: "VE1BB",
  });

  const result = database.deleteContact("va1aa");

  assert.equal(result.contact.callsign, "VA1AA");
  assert.equal(result.deletedQsoCount, 2);
  assert.equal(database.findContact("VA1AA"), null);
  assert.deepEqual(database.listQsos().map((qso) => qso.id), [other.id]);
  assert.notEqual(first.id, other.id);
});

test("deleting an unknown contact does not change saved data", () => {
  const database = testDatabase();
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
  });

  assert.equal(database.deleteContact("VE1BB"), null);
  assert.equal(database.listQsos()[0].id, qso.id);
});

test("map locations prefer locator, then custom location, then disclosed ISED data", () => {
  const directory = {
    address: "123 Main Street",
    city: "Halifax",
    province: "NS",
    postalCode: "B3H 1A1",
    country: "Canada",
  };

  assert.deepEqual(resolveMapLocation({
    gridLocator: "fn84",
    city: "Custom City",
  }, directory), {
    source: "locator",
    locator: "fn84",
    label: "Locator FN84",
  });
  assert.deepEqual(resolveMapLocation({
    city: "Custom City",
    province: "NB",
    country: "Canada",
  }, directory), {
    source: "custom",
    query: "Custom City, NB, Canada",
    label: "Custom City · NB · Canada",
  });
  assert.deepEqual(resolveMapLocation({}, directory), {
    source: "ISED",
    query: "123 Main Street, Halifax, NS, B3H 1A1, Canada",
    label: "Halifax · NS · Canada",
  });
});

test("ISED map locations require a disclosed address", () => {
  assert.equal(resolveMapLocation({}, {
    city: "Halifax",
    province: "NS",
    country: "Canada",
  }), null);
  assert.equal(resolveMapLocation({}, {
    address: "Address not disclosed",
    city: "Halifax",
  }), null);
  assert.equal(resolveMapLocation({
    province: "NS",
    country: "Canada",
  }), null);
  assert.equal(resolveMapLocation({}, {
    address: "123 Main Street",
    province: "NS",
    country: "Canada",
  }), null);
});
