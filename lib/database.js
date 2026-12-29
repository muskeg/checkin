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
  return { contacts: [], qsos: [], netSessions: [] };
}

export class Database {
  constructor(filePath = process.env.DATA_FILE || "data/checkin.json") {
    this.filePath = resolve(filePath);
    this.data = this.#read();
    this.pendingUndos = new Map();
  }

  #read() {
    try {
      const parsed = JSON.parse(readFileSync(this.filePath, "utf8"));
      return {
        contacts: Array.isArray(parsed.contacts) ? parsed.contacts : [],
        qsos: Array.isArray(parsed.qsos) ? parsed.qsos : [],
        netSessions: Array.isArray(parsed.netSessions) ? parsed.netSessions : [],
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

  #rememberUndo(snapshot) {
    const token = randomUUID();
    this.pendingUndos.set(token, {
      ...snapshot,
      expiresAt: Date.now() + 10_000,
    });
    return token;
  }

  exportData() {
    return {
      format: "checkin-backup",
      version: 1,
      createdAt: new Date().toISOString(),
      data: structuredClone(this.data),
    };
  }

  restoreData(backup) {
    if (
      !backup ||
      backup.format !== "checkin-backup" ||
      backup.version !== 1 ||
      !backup.data ||
      !Array.isArray(backup.data.contacts) ||
      !Array.isArray(backup.data.qsos) ||
      !Array.isArray(backup.data.netSessions)
    ) {
      throw new TypeError("This is not a valid Checkin backup");
    }
    const ids = new Set();
    for (const qso of backup.data.qsos) {
      if (
        !qso ||
        typeof qso.id !== "string" ||
        !qso.id ||
        ids.has(qso.id) ||
        typeof qso.occurredAt !== "string" ||
        Number.isNaN(Date.parse(qso.occurredAt))
      ) {
        throw new TypeError("The backup contains invalid QSO data");
      }
      ids.add(qso.id);
    }
    this.data = {
      contacts: structuredClone(backup.data.contacts),
      qsos: structuredClone(backup.data.qsos),
      netSessions: structuredClone(backup.data.netSessions),
    };
    this.pendingUndos.clear();
    this.#write();
    return this.exportData();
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
    const deletedQsos = this.data.qsos.filter((qso) => qsoIds.has(qso.id));
    this.data.contacts = this.data.contacts.filter((contact) => contact.id !== existing.id);
    this.data.qsos = this.data.qsos.filter((qso) => !qsoIds.has(qso.id));
    this.#write();
    return {
      contact: existing,
      deletedQsoCount: qsoIds.size,
      undoToken: this.#rememberUndo({
        type: "contact",
        contact: existing,
        qsos: deletedQsos,
      }),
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
    CONTACT_FIELDS.forEach((field) => {
      if (Object.hasOwn(input, field) && text(input[field]) === "") delete contact[field];
    });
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

  listNetSessions() {
    return [...this.data.netSessions].sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  activeNetSession() {
    return this.listNetSessions().find((session) => session.status === "active") || null;
  }

  openNetSession() {
    return this.listNetSessions().find((session) =>
      ["active", "paused"].includes(session.status),
    ) || null;
  }

  startNetSession(input) {
    if (this.openNetSession()) {
      const error = new TypeError("A Net session is already active or paused");
      error.status = 409;
      throw error;
    }
    const frequency = text(input.frequency);
    const band = text(input.band);
    const radioMode = text(input.radioMode);
    if (!frequency || !band || !radioMode) {
      throw new TypeError("frequency, band, and radioMode are required for a Net session");
    }

    const startedAt = new Date().toISOString();
    const session = {
      id: randomUUID(),
      name: text(input.name) || "Untitled Net",
      frequency,
      band,
      radioMode,
      status: "active",
      startedAt,
      contextEvents: [{
        at: startedAt,
        type: "started",
        frequency,
        band,
        radioMode,
      }],
    };
    this.data.netSessions.push(session);
    this.#write();
    return session;
  }

  endNetSession(id) {
    const existing = this.data.netSessions.find((session) => session.id === id);
    if (!existing) return null;
    if (existing.status === "ended") return existing;

    const endedAt = new Date().toISOString();
    const matchingQsos = this.data.qsos
      .filter((qso) => qso.netSessionId === id)
      .sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
    const session = {
      ...existing,
      status: "ended",
      endedAt,
      summary: {
        qsoCount: matchingQsos.length,
        stationCount: new Set(matchingQsos.map((qso) => qso.callsign).filter(Boolean)).size,
        firstQsoAt: matchingQsos[0]?.occurredAt || null,
        lastQsoAt: matchingQsos.at(-1)?.occurredAt || null,
        durationSeconds: Math.max(
          0,
          Math.round((Date.parse(endedAt) - Date.parse(existing.startedAt)) / 1000),
        ),
      },
    };
    this.data.netSessions = this.data.netSessions.map((entry) =>
      entry.id === id ? session : entry,
    );
    this.#write();
    return session;
  }

  pauseNetSession(id) {
    const existing = this.data.netSessions.find((session) => session.id === id);
    if (!existing) return null;
    if (existing.status === "paused") return existing;
    if (existing.status !== "active") return null;

    const pausedAt = new Date().toISOString();
    const session = {
      ...existing,
      status: "paused",
      pausedAt,
      events: [
        ...(Array.isArray(existing.events) ? existing.events : []),
        { at: pausedAt, type: "paused" },
      ],
    };
    this.data.netSessions = this.data.netSessions.map((entry) =>
      entry.id === id ? session : entry,
    );
    this.#write();
    return session;
  }

  resumeNetSession(id) {
    const existing = this.data.netSessions.find((session) => session.id === id);
    if (!existing) return null;
    if (existing.status === "active") return existing;
    if (existing.status !== "paused") return null;

    const resumedAt = new Date().toISOString();
    const session = {
      ...existing,
      status: "active",
      resumedAt,
      events: [
        ...(Array.isArray(existing.events) ? existing.events : []),
        { at: resumedAt, type: "resumed" },
      ],
    };
    delete session.pausedAt;
    this.data.netSessions = this.data.netSessions.map((entry) =>
      entry.id === id ? session : entry,
    );
    this.#write();
    return session;
  }

  updateNetSessionContext(id, input) {
    const existing = this.data.netSessions.find((session) =>
      session.id === id && ["active", "paused"].includes(session.status),
    );
    if (!existing) return null;
    const frequency = text(input.frequency);
    const band = text(input.band);
    const radioMode = text(input.radioMode);
    if (!frequency || !band || !radioMode) {
      throw new TypeError("frequency, band, and radioMode are required for a Net session");
    }
    if (frequency === existing.frequency &&
        band === existing.band &&
        radioMode === existing.radioMode) {
      return existing;
    }

    const at = new Date().toISOString();
    const session = {
      ...existing,
      frequency,
      band,
      radioMode,
      contextEvents: [
        ...(Array.isArray(existing.contextEvents) ? existing.contextEvents : []),
        { at, type: "context-changed", frequency, band, radioMode },
      ],
    };
    this.data.netSessions = this.data.netSessions.map((entry) =>
      entry.id === id ? session : entry,
    );
    this.#write();
    return session;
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
    const session = input.entryMode === "net" && input.netSessionId
      ? this.data.netSessions.find((candidate) =>
        candidate.id === input.netSessionId && candidate.status === "active",
      )
      : null;
    if (input.entryMode === "net" && input.netSessionId && !session) {
      throw new TypeError("The Net session is no longer active");
    }
    const qso = {
      ...compactFields(input),
      ...(session ? {
        netSessionId: session.id,
        netName: session.name,
        frequency: session.frequency,
        band: session.band,
        radioMode: session.radioMode,
      } : {}),
      id: randomUUID(),
      occurredAt: new Date(occurredAt).toISOString(),
      callsign,
      heardOnly: Boolean(input.heardOnly),
      contactId: contact?.id || null,
      entryMode: input.entryMode === "net" ? "net" : "free",
      createdAt: now,
      mapLocation,
      ...(input.provenance && typeof input.provenance === "object"
        ? { provenance: Object.fromEntries(
          Object.entries(input.provenance).filter(([, value]) => value === "ISED"),
        ) }
        : {}),
    };
    this.data.qsos.push(qso);
    this.#write();
    return qso;
  }

  updateQsoComments(id, comments) {
    const existing = this.data.qsos.find((qso) => qso.id === id);
    if (!existing) return null;

    const updatedAt = new Date().toISOString();
    const nextComments = text(comments);
    const qso = {
      ...existing,
      comments: nextComments,
      updatedAt,
    };
    if (!qso.comments) delete qso.comments;
    if (text(existing.comments) !== nextComments) {
      qso.editedAt = updatedAt;
      qso.editHistory = [
        ...(Array.isArray(existing.editHistory) ? existing.editHistory : []),
        {
          changedAt: updatedAt,
          changes: [{
            field: "comments",
            before: text(existing.comments),
            after: nextComments,
          }],
        },
      ].slice(-20);
      qso.provenance = Object.fromEntries(
        Object.entries(existing.provenance || {}).filter(([field]) => field !== "comments"),
      );
      if (!Object.keys(qso.provenance).length) delete qso.provenance;
    }
    this.data.qsos = this.data.qsos.map((entry) =>
      entry.id === id ? qso : entry,
    );
    this.#write();
    return qso;
  }

  updateQso(id, input) {
    const existing = this.data.qsos.find((qso) => qso.id === id);
    if (!existing) return null;

    const occurredAt = text(input.occurredAt ?? existing.occurredAt);
    if (!occurredAt || Number.isNaN(Date.parse(occurredAt))) {
      throw new TypeError("occurredAt must be a valid timestamp");
    }

    const callsign = normalizeCallsign(input.callsign ?? existing.callsign);
    const supplied = compactFields({ ...existing, ...input });
    const contact = callsign
      ? this.upsertContact({ ...existing, ...input, callsign })
      : null;
    const locationFields = ["gridLocator", "city", "province", "country"];
    const locationChanged = locationFields.some((field) =>
      Object.hasOwn(input, field) && text(input[field]) !== text(existing[field]),
    );
    const mapLocation = input.mapLocation === undefined ||
      (!input.mapLocation && !locationChanged)
      ? existing.mapLocation
      : compactMapLocation(input.mapLocation);
    const qso = {
      ...existing,
      ...supplied,
      id: existing.id,
      occurredAt: new Date(occurredAt).toISOString(),
      callsign,
      heardOnly: input.heardOnly === undefined
        ? Boolean(existing.heardOnly)
        : Boolean(input.heardOnly),
      contactId: contact?.id || null,
      entryMode: (input.entryMode ?? existing.entryMode) === "net" ? "net" : "free",
      mapLocation,
      createdAt: existing.createdAt,
      updatedAt: new Date().toISOString(),
    };

    for (const field of OPTIONAL_TEXT_FIELDS) {
      if (text(input[field]) === "" && input[field] !== undefined) delete qso[field];
    }
    if (!qso.mapLocation) delete qso.mapLocation;
    const trackedFields = [
      "callsign",
      "occurredAt",
      "frequency",
      "band",
      "radioMode",
      "rstSent",
      "rstReceived",
      "comments",
      "name",
      "gridLocator",
      "city",
      "province",
      "country",
      "power",
      "antenna",
      "netName",
      "entryMode",
      "heardOnly",
    ];
    const normalizedValue = (value) => {
      if (typeof value === "boolean") return value;
      return text(value);
    };
    const changes = trackedFields.flatMap((field) => {
      const before = normalizedValue(existing[field]);
      const after = normalizedValue(qso[field]);
      return Object.is(before, after) ? [] : [{ field, before, after }];
    });
    if (changes.length) {
      qso.editHistory = [
        ...(Array.isArray(existing.editHistory) ? existing.editHistory : []),
        { changedAt: qso.updatedAt, changes },
      ].slice(-20);
      qso.editedAt = qso.updatedAt;
      qso.provenance = Object.fromEntries(
        Object.entries(existing.provenance || {}).filter(([field]) =>
          !changes.some((change) => change.field === field),
        ),
      );
      if (!Object.keys(qso.provenance).length) delete qso.provenance;
    }
    this.data.qsos = this.data.qsos.map((entry) =>
      entry.id === id ? qso : entry,
    );
    this.#write();
    return qso;
  }

  deleteQso(id) {
    const existing = this.data.qsos.find((qso) => qso.id === id);
    if (!existing) return null;
    this.data.qsos = this.data.qsos.filter((qso) => qso.id !== id);
    this.#write();
    return {
      qso: existing,
      undoToken: this.#rememberUndo({ type: "qso", qso: existing }),
    };
  }

  undoCreatedQso(id) {
    const existing = this.data.qsos.find((qso) => qso.id === id);
    if (!existing) return null;
    if (Date.now() - Date.parse(existing.createdAt) > 30_000) return null;
    this.data.qsos = this.data.qsos.filter((qso) => qso.id !== id);
    if (
      existing.contactId &&
      !this.data.qsos.some((qso) => qso.contactId === existing.contactId)
    ) {
      const contact = this.data.contacts.find((entry) => entry.id === existing.contactId);
      if (contact && !contact.personalNotes) {
        this.data.contacts = this.data.contacts.filter((entry) => entry.id !== existing.contactId);
      }
    }
    this.#write();
    return existing;
  }

  undoDeletion(token) {
    const snapshot = this.pendingUndos.get(token);
    if (!snapshot) return null;
    this.pendingUndos.delete(token);
    if (snapshot.expiresAt <= Date.now()) return null;
    if (snapshot.type === "qso" && !this.data.qsos.some((qso) => qso.id === snapshot.qso.id)) {
      this.data.qsos.push(snapshot.qso);
    }
    if (snapshot.type === "contact") {
      if (!this.data.contacts.some((contact) => contact.id === snapshot.contact.id)) {
        this.data.contacts.push(snapshot.contact);
      }
      for (const qso of snapshot.qsos) {
        if (!this.data.qsos.some((entry) => entry.id === qso.id)) this.data.qsos.push(qso);
      }
    }
    this.#write();
    return snapshot;
  }
}

export function contactFromISED(record) {
  const firstName = text(record.first_name);
  const surname = text(record.surname);
  const qualifications = Array.isArray(record.qualifications)
    ? record.qualifications
      .filter((qualification) => qualification && typeof qualification === "object")
      .map((qualification) => ({
        code: text(qualification.code),
        name: text(qualification.name),
      }))
      .filter((qualification) => qualification.code || qualification.name)
    : [];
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
    ...(text(record.club_name_2) ? { clubName2: text(record.club_name_2) } : {}),
    ...(text(record.club_address) ? { clubAddress: text(record.club_address) } : {}),
    ...(text(record.club_city) ? { clubCity: text(record.club_city) } : {}),
    ...(text(record.club_province) ? { clubProvince: text(record.club_province) } : {}),
    ...(text(record.club_postal_code) ? { clubPostalCode: text(record.club_postal_code) } : {}),
    ...(qualifications.length ? { qualifications } : {}),
    country: "Canada",
  };
}

export function mergeContactWithISED(
  contact,
  directory,
  { fillMissingOnly = false, preserveFields = [] } = {},
) {
  if (!directory) return { ...contact };
  const directoryFields = Object.fromEntries(
    Object.entries(directory).filter(([key, value]) =>
      key !== "callsign" &&
      key !== "personalNotes" &&
      typeof value === "string" &&
      value.trim() !== "",
    ),
  );
  const fillFields = Object.fromEntries(
    Object.entries(directoryFields).filter(([key]) =>
      !preserveFields.includes(key) && (!fillMissingOnly || !text(contact[key])),
    ),
  );
  return {
    ...contact,
    ...fillFields,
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
    netSessionId: form.get("netSessionId"),
  };
}
