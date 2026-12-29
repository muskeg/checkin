import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const outputPath = resolve(process.argv[2] || "demo/checkin-demo-backup.json");
const baseTime = Date.parse("2026-01-15T16:00:00.000Z");
const bands = ["80m", "40m", "20m", "15m", "10m", "2m"];
const modes = ["SSB", "CW", "FT8", "FM"];
const cities = ["Halifax", "Moncton", "Québec", "Ottawa", "Winnipeg", "Calgary"];
const provinces = ["NS", "NB", "QC", "ON", "MB", "AB"];
const contacts = [];
const qsos = [];
const activeSession = {
  id: "demo-active-net",
  name: "Thursday community Net",
  frequency: "146.520 MHz",
  band: "2m",
  radioMode: "FM",
  status: "active",
  startedAt: new Date(baseTime + 497 * 90_000).toISOString(),
  contextEvents: [{
    at: new Date(baseTime + 497 * 90_000).toISOString(),
    type: "started",
    frequency: "146.520 MHz",
    band: "2m",
    radioMode: "FM",
  }],
};

for (let index = 0; index < 500; index += 1) {
  const callsign = `V${index % 2 ? "E" : "A"}${1 + index % 7}${String.fromCharCode(65 + index % 26)}${String(index % 100).padStart(2, "0")}`;
  const contactId = `demo-contact-${index + 1}`;
  const occurredAt = new Date(baseTime + index * 90_000).toISOString();
  const cityIndex = index % cities.length;
  const partial = index % 11 === 0;
  const inNet = index >= 497;
  contacts.push({
    id: contactId,
    callsign,
    ...(partial ? {} : { name: `Operator ${index + 1}` }),
    ...(partial ? {} : { city: cities[cityIndex], province: provinces[cityIndex], country: "Canada" }),
    createdAt: occurredAt,
    updatedAt: occurredAt,
    ...(index % 37 === 0 ? { personalNotes: "Demonstration operator note." } : {}),
  });
  qsos.push({
    id: `demo-qso-${index + 1}`,
    callsign,
    contactId,
    occurredAt,
    createdAt: occurredAt,
    entryMode: inNet ? "net" : "free",
    ...(inNet ? {
      netSessionId: activeSession.id,
      netName: activeSession.name,
    } : {}),
    frequency: inNet ? activeSession.frequency : `${14 + index % 7}.${(index % 3) * 100} MHz`,
    band: inNet ? activeSession.band : bands[index % bands.length],
    radioMode: inNet ? activeSession.radioMode : modes[index % modes.length],
    rstSent: modes[index % modes.length] === "CW" ? "599" : "59",
    rstReceived: modes[index % modes.length] === "CW" ? "599" : "59",
    ...(partial ? {} : {
      city: cities[cityIndex],
      province: provinces[cityIndex],
      country: "Canada",
    }),
    ...(index % 4 === 0 ? { gridLocator: "FN54" } : {}),
    heardOnly: index % 13 === 0,
  });
}

const backup = {
  format: "checkin-backup",
  version: 1,
  createdAt: new Date().toISOString(),
  data: {
    contacts,
    qsos,
    netSessions: [activeSession],
  },
};

mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(backup, null, 2)}\n`);
console.log(`Generated ${qsos.length} contacts at ${outputPath}`);
