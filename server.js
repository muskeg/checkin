import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Database, mergeContactWithISED } from "./lib/database.js";
import { lookupCallsign, searchCallsignRecords, searchCallsigns } from "./lib/callsigns.js";
import { resolveMapLocation } from "./lib/locations.js";
import { measurements, recordMeasurement, timingHeader } from "./lib/performance.js";

const publicDirectory = resolve(fileURLToPath(new URL("./public", import.meta.url)));
const database = new Database();
const port = Number.parseInt(process.env.PORT || "3000", 10);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".ico": "image/x-icon",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

function sendJson(response, status, body) {
  const durationMs = performance.now() - (response.startedAt || performance.now());
  const timings = response.serverTimings || [];
  timings.push(timingHeader("server", durationMs));
  recordMeasurement("server", `${response.requestMethod || "request"} ${response.requestPath || ""}`, durationMs);
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "server-timing": timings.join(", "),
  });
  response.end(JSON.stringify(body));
}

async function readJson(request, maximumBytes = 64_000) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > maximumBytes) {
      const error = new Error("Request body is too large");
      error.status = 413;
      throw error;
    }
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
  } catch {
    const error = new Error("Request body must be valid JSON");
    error.status = 400;
    throw error;
  }
}

function routeError(response, error) {
  const status = error.status || (error instanceof TypeError ? 400 : 500);
  console.error(error);
  sendJson(response, status, {
    error: status >= 500 ? "The request could not be completed." : error.message,
  });
}

async function handleApi(request, response, url) {
  if (request.method === "GET" && url.pathname === "/api/performance") {
    return sendJson(response, 200, { records: measurements() });
  }

  if (request.method === "GET" && url.pathname === "/api/backup") {
    return sendJson(response, 200, database.exportData());
  }

  if (request.method === "POST" && url.pathname === "/api/restore") {
    const restored = database.restoreData(await readJson(request, 10_000_000));
    return sendJson(response, 200, {
      restored: true,
      contactCount: restored.data.contacts.length,
      qsoCount: restored.data.qsos.length,
      netSessionCount: restored.data.netSessions.length,
    });
  }

  const undoMatch = request.method === "POST" &&
    url.pathname.match(/^\/api\/undo\/([^/]+)$/);
  if (undoMatch) {
    const snapshot = database.undoDeletion(decodeURIComponent(undoMatch[1]));
    return sendJson(response, snapshot ? 200 : 404, snapshot
      ? { restored: true, type: snapshot.type }
      : { error: "The undo window has expired or was already used." });
  }

  if (request.method === "GET" && url.pathname === "/api/callsigns/suggest") {
    const query = (url.searchParams.get("q") || "").trim();
    if (query.length < 2) return sendJson(response, 200, { records: [], warning: null });

    const local = database.listContacts(query).slice(0, 8).map((record) => ({
      ...record,
      source: "local",
    }));
    let remote = [];
    let warning = null;
    const startedAt = performance.now();
    try {
      remote = await searchCallsigns(query, 8, { timeoutMs: 3500 });
    } catch (error) {
      console.error(error);
      warning = "ISED lookup is unavailable. Local records are still searchable.";
    } finally {
      const durationMs = performance.now() - startedAt;
      recordMeasurement("ised", "search", durationMs);
      response.serverTimings ||= [];
      response.serverTimings.push(timingHeader("ised", durationMs));
    }

    const records = new Map(local.map((record) => [record.callsign, { ...record, source: "local" }]));
    for (const record of remote) {
      records.set(record.callsign, {
        ...mergeContactWithISED(records.get(record.callsign) || {}, record, {
          fillMissingOnly: true,
        }),
        source: records.has(record.callsign) ? "local + ISED" : "ISED",
      });
    }
    return sendJson(response, 200, {
      records: [...records.values()]
        .sort((a, b) => {
          const aExact = a.callsign === query.toUpperCase() ? 0 : 1;
          const bExact = b.callsign === query.toUpperCase() ? 0 : 1;
          return aExact - bExact || a.callsign.localeCompare(b.callsign);
        })
        .slice(0, 8),
      warning,
    });
  }

  if (request.method === "GET" && url.pathname === "/api/callsigns/search") {
    const query = (url.searchParams.get("q") || "").trim().toUpperCase();
    if (query.length < 2 || query.length > 32) {
      return sendJson(response, 400, {
        error: "Enter between 2 and 32 characters from the callsign.",
      });
    }
    const startedAt = performance.now();
    try {
      const result = await searchCallsignRecords(query, 50, { timeoutMs: 5000 });
      return sendJson(response, 200, { ...result, query });
    } catch (error) {
      console.error(error);
      return sendJson(response, 503, {
        error: "The ISED callsign directory is unavailable right now. Try again shortly.",
      });
    } finally {
      const durationMs = performance.now() - startedAt;
      recordMeasurement("ised", "lookup", durationMs);
      response.serverTimings ||= [];
      response.serverTimings.push(timingHeader("ised", durationMs));
    }
  }

  if (request.method === "POST" && url.pathname === "/api/contacts") {
    const contact = database.upsertContact(await readJson(request));
    return sendJson(response, 201, { contact });
  }

  if (request.method === "GET" && url.pathname === "/api/contacts") {
    return sendJson(response, 200, { records: database.listContacts() });
  }

  const contactDeleteMatch = request.method === "DELETE" &&
    url.pathname.match(/^\/api\/contacts\/([^/]+)$/);
  if (contactDeleteMatch) {
    const result = database.deleteContact(decodeURIComponent(contactDeleteMatch[1]));
    return sendJson(response, result ? 200 : 404, result
      ? {
        deleted: true,
        deletedQsoCount: result.deletedQsoCount,
        undoToken: result.undoToken,
      }
      : { error: "Contact not found" });
  }

  const noteMatch = request.method === "PATCH" &&
    url.pathname.match(/^\/api\/contacts\/([^/]+)\/notes$/);
  if (noteMatch) {
    const input = await readJson(request);
    if (typeof input.personalNotes !== "string") {
      const error = new TypeError("personalNotes must be a string");
      error.status = 400;
      throw error;
    }
    if (input.personalNotes.length > 4_000) {
      const error = new TypeError("personalNotes must be 4,000 characters or fewer");
      error.status = 400;
      throw error;
    }
    const contact = database.updateContactNotes(
      decodeURIComponent(noteMatch[1]),
      input.personalNotes,
    );
    return sendJson(response, contact ? 200 : 404, contact
      ? { contact }
      : { error: "Contact not found" });
  }

  if (request.method === "GET" && url.pathname === "/api/directory") {
    const qsos = database.listQsos();
    const contacts = database.listContacts();
    const records = contacts.map((contact) => {
      const matchingQsos = qsos.filter((qso) => qso.contactId === contact.id);
      return {
        ...contact,
        source: "local",
        qsoCount: matchingQsos.length,
        firstLoggedAt: matchingQsos.at(-1)?.occurredAt || null,
        lastLoggedAt: matchingQsos[0]?.occurredAt || null,
        history: matchingQsos,
      };
    });
    return sendJson(response, 200, { records, warning: null });
  }

  const directoryDetailMatch = request.method === "GET" &&
    url.pathname.match(/^\/api\/directory\/([^/]+)$/);
  if (directoryDetailMatch) {
    const callsign = decodeURIComponent(directoryDetailMatch[1]).toUpperCase();
    const contact = database.listContacts().find((record) =>
      record.callsign.toUpperCase() === callsign,
    );
    if (!contact) return sendJson(response, 404, { error: "Directory contact not found" });
    let record = contact;
    let source = "local";
    let warning = null;
    const startedAt = performance.now();
    try {
      const directory = await lookupCallsign(contact.callsign, { timeoutMs: 2500 });
      if (directory) {
        record = mergeContactWithISED(contact, directory);
        source = "ISED";
      } else {
        warning = "No official ISED record was found. Saved details are shown instead.";
      }
    } catch (error) {
      console.error(error);
      warning = "ISED details are unavailable right now. Saved local details remain usable.";
    } finally {
      const durationMs = performance.now() - startedAt;
      recordMeasurement("ised", "directory-detail", durationMs);
      response.serverTimings ||= [];
      response.serverTimings.push(timingHeader("ised", durationMs));
    }
    const matchingQsos = database.listQsos().filter((qso) => qso.contactId === contact.id);
    return sendJson(response, 200, {
      record: {
        ...record,
        source,
        qsoCount: matchingQsos.length,
        firstLoggedAt: matchingQsos.at(-1)?.occurredAt || null,
        lastLoggedAt: matchingQsos[0]?.occurredAt || null,
        history: matchingQsos,
      },
      warning,
    });
  }

  if (request.method === "GET" && url.pathname === "/api/qsos") {
    return sendJson(response, 200, { records: database.listQsos() });
  }

  if (request.method === "GET" && url.pathname === "/api/net-sessions") {
    return sendJson(response, 200, { records: database.listNetSessions() });
  }

  if (request.method === "POST" && url.pathname === "/api/net-sessions") {
    const session = database.startNetSession(await readJson(request));
    return sendJson(response, 201, { session });
  }

  const sessionEndMatch = request.method === "PATCH" &&
    url.pathname.match(/^\/api\/net-sessions\/([^/]+)\/end$/);
  if (sessionEndMatch) {
    const session = database.endNetSession(decodeURIComponent(sessionEndMatch[1]));
    return sendJson(response, session ? 200 : 404, session
      ? { session }
      : { error: "Net session not found" });
  }

  const sessionActionMatch = request.method === "PATCH" &&
    url.pathname.match(/^\/api\/net-sessions\/([^/]+)\/(pause|resume|context)$/);
  if (sessionActionMatch) {
    const id = decodeURIComponent(sessionActionMatch[1]);
    const action = sessionActionMatch[2];
    const session = action === "pause"
      ? database.pauseNetSession(id)
      : action === "resume"
        ? database.resumeNetSession(id)
        : database.updateNetSessionContext(id, await readJson(request));
    return sendJson(response, session ? 200 : 404, session
      ? { session }
      : { error: "Net session is not available for this action" });
  }

  if (request.method === "POST" && url.pathname === "/api/qsos") {
    const input = await readJson(request);
    const submitted = { ...input };
    const callsign = typeof input.callsign === "string" ? input.callsign.trim().toUpperCase() : "";
    let directory = null;
    let warning = null;
    const startedAt = performance.now();
    if (callsign) {
      try {
        directory = await lookupCallsign(callsign, { timeoutMs: 750 });
        if (directory) {
          Object.assign(input, mergeContactWithISED(input, directory, {
            fillMissingOnly: true,
            preserveFields: Array.isArray(input.manualFields) ? input.manualFields : [],
          }));
          input.provenance = Object.fromEntries(
            Object.keys(directory).filter((field) =>
              field !== "callsign" &&
              field in input &&
              input[field] !== submitted[field] &&
              Boolean(input[field]),
            ).map((field) => [field, "ISED"]),
          );
        }
      } catch (error) {
        console.error(error);
        warning = "The QSO was saved, but ISED contact details could not be checked.";
      }
    }
    const durationMs = performance.now() - startedAt;
    recordMeasurement("ised", "qso-enrich", durationMs);
    response.serverTimings ||= [];
    response.serverTimings.push(timingHeader("ised", durationMs));
    input.mapLocation = resolveMapLocation(submitted, directory);
    const qso = database.createQso(input);
    return sendJson(response, 201, {
      qso,
      warning,
      contactSource: directory ? "ISED" : null,
    });
  }

  const qsoCommentsMatch = request.method === "PATCH" &&
    url.pathname.match(/^\/api\/qsos\/([^/]+)\/comments$/);
  if (qsoCommentsMatch) {
    const input = await readJson(request);
    if (typeof input.comments !== "string") {
      const error = new TypeError("comments must be a string");
      error.status = 400;
      throw error;
    }
    if (input.comments.length > 4_000) {
      const error = new TypeError("comments must be 4,000 characters or fewer");
      error.status = 400;
      throw error;
    }
    const qso = database.updateQsoComments(decodeURIComponent(qsoCommentsMatch[1]), input.comments);
    return sendJson(response, qso ? 200 : 404, qso
      ? { qso }
      : { error: "QSO not found" });
  }

  const qsoUpdateMatch = request.method === "PATCH" &&
    url.pathname.match(/^\/api\/qsos\/([^/]+)$/);
  if (qsoUpdateMatch) {
    const input = await readJson(request);
    const submitted = { ...input };
    const callsign = typeof input.callsign === "string" ? input.callsign.trim().toUpperCase() : "";
    let directory = null;
    let warning = null;
    const startedAt = performance.now();
    if (callsign) {
      try {
        directory = await lookupCallsign(callsign, { timeoutMs: 750 });
        if (directory) {
          Object.assign(input, mergeContactWithISED(input, directory, {
            fillMissingOnly: true,
            preserveFields: Object.keys(input),
          }));
        }
      } catch (error) {
        console.error(error);
        warning = "The QSO was updated, but ISED contact details could not be refreshed.";
      }
    }
    const durationMs = performance.now() - startedAt;
    recordMeasurement("ised", "qso-refresh", durationMs);
    response.serverTimings ||= [];
    response.serverTimings.push(timingHeader("ised", durationMs));
    input.mapLocation = resolveMapLocation({ ...submitted, ...input }, directory);
    const qso = database.updateQso(decodeURIComponent(qsoUpdateMatch[1]), input);
    return sendJson(response, qso ? 200 : 404, qso
      ? { qso, warning }
      : { error: "QSO not found" });
  }

  const undoCreationMatch = request.method === "POST" &&
    url.pathname.match(/^\/api\/qsos\/([^/]+)\/undo-creation$/);
  if (undoCreationMatch) {
    const qso = database.undoCreatedQso(decodeURIComponent(undoCreationMatch[1]));
    return sendJson(response, qso ? 200 : 404, qso
      ? { undone: true }
      : { error: "QSO not found" });
  }

  const deleteMatch = request.method === "DELETE" && url.pathname.match(/^\/api\/qsos\/([^/]+)$/);
  if (deleteMatch) {
    const result = database.deleteQso(decodeURIComponent(deleteMatch[1]));
    return sendJson(response, result ? 200 : 404, result
      ? { deleted: true, undoToken: result.undoToken, qso: result.qso }
      : { error: "QSO not found" });
  }

  sendJson(response, 404, { error: "Not found" });
}

async function serveStatic(request, response, url) {
  const pathname = url.pathname === "/"
    ? "/index.html"
    : ["/map", "/map/"].includes(url.pathname)
      ? "/map.html"
      : ["/directory", "/directory/"].includes(url.pathname)
        ? "/directory.html"
        : ["/lookup", "/lookup/"].includes(url.pathname)
          ? "/lookup.html"
        : url.pathname;
  const relative = decodeURIComponent(pathname).replace(/^\/+/, "");
  const filePath = resolve(publicDirectory, relative);
  if (filePath !== publicDirectory && !filePath.startsWith(`${publicDirectory}${sep}`)) {
    return sendJson(response, 403, { error: "Forbidden" });
  }
  try {
    const content = await readFile(filePath);
    response.writeHead(200, {
      "content-type": mimeTypes[extname(filePath)] || "application/octet-stream",
      "cache-control": "no-cache",
    });
    response.end(content);
  } catch (error) {
    if (error.code === "ENOENT") return sendJson(response, 404, { error: "Not found" });
    routeError(response, error);
  }
}

const server = createServer(async (request, response) => {
  response.startedAt = performance.now();
  response.requestMethod = request.method;
  response.requestPath = request.url;
  try {
    const url = new URL(request.url, `http://${request.headers.host || "localhost"}`);
    if (request.method === "GET" && (url.pathname === "/healthz" || url.pathname === "/readyz")) {
      sendJson(response, 200, { status: "ok" });
    } else if (url.pathname.startsWith("/api/")) {
      await handleApi(request, response, url);
    } else {
      await serveStatic(request, response, url);
    }
  } catch (error) {
    routeError(response, error);
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Checkin is listening on http://0.0.0.0:${port}`);
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    console.log(`Received ${signal}; shutting down.`);
    server.close((error) => {
      if (error) {
        console.error(error);
        process.exitCode = 1;
      }
    });
  });
}
