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

test("ISED contacts retain club details and qualifications for lookup cards", () => {
  assert.deepEqual(contactFromISED({
    callsign: " va1aa ",
    first_name: "Alice",
    surname: "Example",
    address_line: "123 Main Street",
    city: "Halifax",
    province: "NS",
    postal_code: "B3H 1A1",
    club_name: "Halifax Amateur Radio Club",
    club_name_2: "HARC",
    club_address: "1 Radio Lane",
    club_city: "Dartmouth",
    club_province: "NS",
    club_postal_code: "B2Y 1A2",
    qualifications: [
      { code: "A", name: "Basic Qualification" },
      { code: "D", name: "Advanced Qualification" },
    ],
  }), {
    callsign: "VA1AA",
    firstName: "Alice",
    surname: "Example",
    name: "Alice Example",
    address: "123 Main Street",
    city: "Halifax",
    province: "NS",
    postalCode: "B3H 1A1",
    clubName: "Halifax Amateur Radio Club",
    clubName2: "HARC",
    clubAddress: "1 Radio Lane",
    clubCity: "Dartmouth",
    clubProvince: "NS",
    clubPostalCode: "B2Y 1A2",
    qualifications: [
      { code: "A", name: "Basic Qualification" },
      { code: "D", name: "Advanced Qualification" },
    ],
    country: "Canada",
  });
});

test("a timestamp is sufficient to create a QSO", () => {
  const database = testDatabase();
  const qso = database.createQso({ occurredAt: "2026-12-21T01:30:00.000Z" });

  assert.equal(qso.callsign, "");
  assert.equal(qso.contactId, null);
  assert.deepEqual(database.listContacts(), []);
  assert.equal(database.listQsos().length, 1);
});

test("Net sessions persist immutable context and an end summary", () => {
  const database = testDatabase();
  const session = database.startNetSession({
    name: "Monday evening net",
    frequency: "146.520 MHz",
    band: "2m",
    radioMode: "FM",
  });
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    entryMode: "net",
    netSessionId: session.id,
    frequency: "147.000 MHz",
    band: "70cm",
    radioMode: "DMR",
  });

  assert.equal(qso.netSessionId, session.id);
  assert.equal(qso.netName, "Monday evening net");
  assert.equal(qso.frequency, "146.520 MHz");
  assert.equal(qso.band, "2m");
  assert.equal(qso.radioMode, "FM");
  assert.equal(database.activeNetSession().id, session.id);
  assert.throws(() => database.startNetSession({
    frequency: "7.100 MHz",
    band: "40m",
    radioMode: "SSB",
  }), /already active/);

  const ended = database.endNetSession(session.id);
  assert.equal(ended.status, "ended");
  assert.equal(ended.summary.qsoCount, 1);
  assert.equal(ended.summary.stationCount, 1);
  assert.equal(ended.summary.firstQsoAt, qso.occurredAt);
  assert.equal(database.activeNetSession(), null);
  assert.throws(() => database.createQso({
    occurredAt: "2026-12-21T01:45:00.000Z",
    entryMode: "net",
    netSessionId: session.id,
  }), /no longer active/);
});

test("Net sessions can pause, resume, and date setup changes without changing old QSOs", () => {
  const database = testDatabase();
  const session = database.startNetSession({
    name: "Mobile net",
    frequency: "146.520 MHz",
    band: "2m",
    radioMode: "FM",
  });
  const first = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    entryMode: "net",
    netSessionId: session.id,
  });

  const paused = database.pauseNetSession(session.id);
  assert.equal(paused.status, "paused");
  assert.throws(() => database.createQso({
    occurredAt: "2026-12-21T01:31:00.000Z",
    entryMode: "net",
    netSessionId: session.id,
  }), /no longer active/);

  const resumed = database.resumeNetSession(session.id);
  assert.equal(resumed.status, "active");
  const changed = database.updateNetSessionContext(session.id, {
    frequency: "147.000 MHz",
    band: "2m",
    radioMode: "FM",
  });
  assert.equal(changed.contextEvents.at(-1).type, "context-changed");

  const second = database.createQso({
    occurredAt: "2026-12-21T01:32:00.000Z",
    callsign: "VE1BB",
    entryMode: "net",
    netSessionId: session.id,
  });
  assert.equal(first.frequency, "146.520 MHz");
  assert.equal(second.frequency, "147.000 MHz");
  assert.equal(database.endNetSession(session.id).summary.qsoCount, 2);
});

test("QSO comments can be added, replaced, and removed without changing the contact", () => {
  const database = testDatabase();
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    frequency: "14.205 MHz",
    comments: "Strong signal",
  });

  const updated = database.updateQsoComments(qso.id, "Strong signal\nMet at the net");

  assert.equal(updated.comments, "Strong signal\nMet at the net");
  assert.equal(updated.frequency, "14.205 MHz");
  assert.equal(updated.callsign, "VA1AA");
  assert.equal(updated.editHistory[0].changes[0].field, "comments");
  assert.equal(updated.editedAt, updated.updatedAt);
  assert.equal(database.listQsos()[0].comments, "Strong signal\nMet at the net");

  const cleared = database.updateQsoComments(qso.id, "   ");
  assert.equal("comments" in cleared, false);
  assert.equal(database.updateQsoComments("missing-id", "Note"), null);
});

test("a QSO can be edited without losing existing metadata", () => {
  const database = testDatabase();
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    name: "A. Operator",
    city: "Halifax",
    frequency: "14.205 MHz",
    comments: "Strong signal",
  });

  const updated = database.updateQso(qso.id, {
    occurredAt: "2026-12-21T01:45:00.000Z",
    callsign: "VE1BB",
    frequency: "14.210 MHz",
    radioMode: "SSB",
    comments: "",
  });

  assert.equal(updated.id, qso.id);
  assert.equal(updated.createdAt, qso.createdAt);
  assert.equal(updated.callsign, "VE1BB");
  assert.equal(updated.contactId, database.findContact("VE1BB").id);
  assert.equal(updated.name, "A. Operator");
  assert.equal(updated.city, "Halifax");
  assert.equal(updated.frequency, "14.210 MHz");
  assert.equal(updated.radioMode, "SSB");
  assert.equal("comments" in updated, false);
  assert.ok(updated.updatedAt);
  assert.equal(database.updateQso("missing-id", {}), null);
});

test("editing a QSO validates its timestamp and can preserve the contact", () => {
  const database = testDatabase();
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    band: "20m",
  });

  assert.throws(() => database.updateQso(qso.id, {
    occurredAt: "not-a-date",
  }), /valid timestamp/);

  const updated = database.updateQso(qso.id, {
    band: "40m",
    occurredAt: qso.occurredAt,
    callsign: qso.callsign,
  });
  assert.equal(updated.contactId, qso.contactId);
  assert.equal(updated.band, "40m");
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

test("ISED merge can fill missing fields without replacing user edits", () => {
  const merged = mergeContactWithISED({
    callsign: "VA1AA",
    name: "Manually entered name",
    city: "",
  }, {
    callsign: "VA1AA",
    name: "Official Name",
    city: "Halifax",
  }, { fillMissingOnly: true });

  assert.equal(merged.name, "Manually entered name");
  assert.equal(merged.city, "Halifax");
});

test("ISED merge preserves deliberately cleared fields and contact updates can clear them", () => {
  const merged = mergeContactWithISED({
    callsign: "VA1AA",
    name: "",
    city: "Moncton",
  }, {
    callsign: "VA1AA",
    name: "Official Name",
    city: "Halifax",
  }, {
    fillMissingOnly: true,
    preserveFields: ["name"],
  });
  const database = testDatabase();
  database.upsertContact({ callsign: "VA1AA", name: "Saved Name" });
  const updated = database.upsertContact({ callsign: "VA1AA", name: "" });

  assert.equal(merged.name, "");
  assert.equal(merged.city, "Moncton");
  assert.equal("name" in updated, false);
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

test("QSO edits retain a minimal local history and clear edited provenance", () => {
  const database = testDatabase();
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    city: "Halifax",
    band: "20m",
    provenance: { city: "ISED" },
  });

  const updated = database.updateQso(qso.id, {
    ...qso,
    city: "Dartmouth",
    band: "40m",
  });

  assert.equal(updated.editedAt, updated.updatedAt);
  assert.equal("provenance" in updated, false);
  assert.deepEqual(updated.editHistory[0].changes.map((change) => change.field), [
    "band",
    "city",
  ]);
});

test("deleted QSO and contact data can be restored with an undo token", () => {
  const database = testDatabase();
  const first = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
  });
  database.createQso({
    occurredAt: "2026-12-21T01:45:00.000Z",
    callsign: "VA1AA",
  });

  const qsoDeletion = database.deleteQso(first.id);
  assert.equal(database.listQsos().length, 1);
  assert.equal(database.undoDeletion(qsoDeletion.undoToken).type, "qso");
  assert.equal(database.listQsos().length, 2);

  const contactDeletion = database.deleteContact("VA1AA");
  assert.equal(database.listQsos().length, 0);
  database.undoDeletion(contactDeletion.undoToken);
  assert.equal(database.listQsos().length, 2);
  assert.ok(database.findContact("VA1AA"));
  assert.equal(database.undoDeletion(contactDeletion.undoToken), null);
});

test("undoing a creation removes its otherwise unused contact", () => {
  const database = testDatabase();
  const qso = database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
  });

  assert.equal(database.undoCreatedQso(qso.id).id, qso.id);
  assert.equal(database.listQsos().length, 0);
  assert.equal(database.findContact("VA1AA"), null);
  assert.equal(database.undoCreatedQso(qso.id), null);
});

test("a full backup can be restored and rejects invalid data", () => {
  const database = testDatabase();
  database.createQso({
    occurredAt: "2026-12-21T01:30:00.000Z",
    callsign: "VA1AA",
    comments: "Backed up",
  });
  const backup = database.exportData();

  database.deleteQso(backup.data.qsos[0].id);
  database.restoreData(backup);

  assert.equal(database.listQsos().length, 1);
  assert.equal(database.listQsos()[0].comments, "Backed up");
  assert.throws(() => database.restoreData({ format: "other" }), /valid Checkin backup/);
  assert.throws(() => database.restoreData({
    ...backup,
    data: { ...backup.data, qsos: [{ id: "broken", occurredAt: "invalid" }] },
  }), /invalid QSO/);
});
