import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { randomUUID } from "node:crypto";

const OPTIONAL_TEXT_FIELDS = [
  "name",
  "firstName",
  "surname",
  "city",
  "province",
  "country",
  "postalCode",
  "address",
  "clubName",
  "gridLocator",
  "frequency",
  "band",
  "radioMode",
  "rstSent",
  "rstReceived",
  "power",
  "antenna",
  "netName",
  "comments",
];

const CONTACT_FIELDS = [
  "name",
  "firstName",
  "surname",
  "city",
  "province",
  "country",
  "postalCode",
  "address",
  "clubName",
  "gridLocator",
  "personalNotes",
];

function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeCallsign(value) {
  return text(value).toUpperCase();
}

function compactFields(input, fields = OPTIONAL_TEXT_FIELDS) {
  return Object.fromEntries(
    fields.map((field) => [field, text(input[field])]).filter(([, value]) => value !== ""),
  );
}

function compactMapLocation(value) {
  if (!value || typeof value !== "object") return null;
  const source = text(value.source);
  const locator = text(value.locator);
  const query = text(value.query);
  const label = text(value.label);
  if (source === "locator" && locator) return { source, locator, label };
  if (["custom", "ISED"].includes(source) && query) return { source, query, label };
  return null;
}

function initialData() {
  return { contacts: [], qsos: [] };
}

export class Database {
  constructor(filePath = process.env.DATA_FILE || "data/checkin.json") {
    this.filePath = resolve(filePath);
    this.data = this.#read();
  }

  #read() {
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
      return {
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
        qsos: Array.isArray(parsed.qsos) ? parsed.qsos : [],
      };
    } catch (error) {
      if (error.code === "ENOENT") return initialData();
      throw new Error(`Cannot read database ${this.filePath}: ${error.message}`);
    }
  }

  #write() {
    mkdirSync(dirname(this.filePath), { recursive: true });
    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;
    writeFileSync(temporaryPath, `${JSON.stringify(this.data, null, 2)}\n`, "utf8");
    renameSync(temporaryPath, this.filePath);
  }

  listContacts(query = "") {
    const needle = text(query).toUpperCase();
    return this.data.contacts
      .filter((contact) =>
        !needle ||
        [contact.callsign, contact.name, contact.city, contact.province, contact.gridLocator]
          .some((value) => text(value).toUpperCase().includes(needle)),
      )
      .sort((a, b) => a.callsign.localeCompare(b.callsign));
  }

  findContact(callsign) {
    const normalized = normalizeCallsign(callsign);
    return this.data.contacts.find((contact) => contact.callsign === normalized) || null;
  }

  updateContactNotes(callsign, personalNotes) {
    const existing = this.findContact(callsign);
    if (!existing) return null;

    const contact = {
      ...existing,
      personalNotes: text(personalNotes),
      updatedAt: new Date().toISOString(),
    };
    if (!contact.personalNotes) delete contact.personalNotes;
    this.data.contacts = this.data.contacts.map((entry) =>
      entry.id === existing.id ? contact : entry,
    );
    this.#write();
    return contact;
  }

  deleteContact(callsign) {
    const existing = this.findContact(callsign);
    if (!existing) return null;

    const qsoIds = new Set(
      this.data.qsos
        .filter((qso) =>
          qso.contactId === existing.id ||
          normalizeCallsign(qso.callsign) === existing.callsign,
        )
        .map((qso) => qso.id),
    );
    this.data.contacts = this.data.contacts.filter((contact) => contact.id !== existing.id);
    this.data.qsos = this.data.qsos.filter((qso) => !qsoIds.has(qso.id));
    this.#write();
    return {
      contact: existing,
      deletedQsoCount: qsoIds.size,
    };
  }

  upsertContact(input) {
    const callsign = normalizeCallsign(input.callsign);
    if (!callsign) throw new TypeError("callsign is required for a contact");

    const now = new Date().toISOString();
    const existing = this.findContact(callsign);
    const supplied = compactFields(input, CONTACT_FIELDS);
    const contact = {
      ...existing,
      ...supplied,
      id: existing?.id || randomUUID(),
      callsign,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
    };

    if (input.country === null) delete contact.country;
    if (existing) {
      this.data.contacts = this.data.contacts.map((entry) =>
        entry.id === existing.id ? contact : entry,
      );
    } else {
      this.data.contacts.push(contact);
    }
    this.#write();
    return contact;
  }

  listQsos() {
    return [...this.data.qsos].sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  }

  createQso(input) {
    const occurredAt = text(input.occurredAt);
    if (!occurredAt || Number.isNaN(Date.parse(occurredAt))) {
      throw new TypeError("occurredAt must be a valid timestamp");
    }

    const callsign = normalizeCallsign(input.callsign);
    const contact = callsign ? this.upsertContact(input) : null;
    const mapLocation = compactMapLocation(input.mapLocation);
    const now = new Date().toISOString();
    const qso = {
      ...compactFields(input),
      id: randomUUID(),
      occurredAt: new Date(occurredAt).toISOString(),
      callsign,
      heardOnly: Boolean(input.heardOnly),
      contactId: contact?.id || null,
      entryMode: input.entryMode === "net" ? "net" : "free",
      createdAt: now,
      mapLocation,
    };
    this.data.qsos.push(qso);
    this.#write();
    return qso;
  }

  deleteQso(id) {
    const before = this.data.qsos.length;
    this.data.qsos = this.data.qsos.filter((qso) => qso.id !== id);
    if (this.data.qsos.length === before) return false;
    this.#write();
    return true;
  }
}

export function contactFromISED(record) {
  const firstName = text(record.first_name);
  const surname = text(record.surname);
  return {
    callsign: normalizeCallsign(record.callsign),
    firstName,
    surname,
    name: [firstName, surname].filter(Boolean).join(" "),
    address: text(record.address_line),
    city: text(record.city),
    province: text(record.province),
    postalCode: text(record.postal_code),
    clubName: text(record.club_name) || text(record.club_name_2),
    country: "Canada",
  };
}

export function mergeContactWithISED(contact, directory) {
  if (!directory) return { ...contact };
  const directoryFields = Object.fromEntries(
    Object.entries(directory).filter(([key, value]) =>
      key !== "callsign" &&
      key !== "personalNotes" &&
      typeof value === "string" &&
      value.trim() !== "",
    ),
  );
  return {
    ...contact,
    ...directoryFields,
    callsign: contact.callsign || directory.callsign,
  };
}

export function qsoPayloadFromForm(form) {
  return {
    occurredAt: form.get("occurredAt"),
    callsign: form.get("callsign"),
    name: form.get("name"),
    city: form.get("city"),
    province: form.get("province"),
    country: form.get("country"),
    gridLocator: form.get("gridLocator"),
    frequency: form.get("frequency"),
    band: form.get("band"),
    radioMode: form.get("radioMode"),
    rstSent: form.get("rstSent"),
    rstReceived: form.get("rstReceived"),
    power: form.get("power"),
    antenna: form.get("antenna"),
    netName: form.get("netName"),
    comments: form.get("comments"),
    heardOnly: form.get("heardOnly") === "on",
    entryMode: form.get("entryMode"),
  };
}
