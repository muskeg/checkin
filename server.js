import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { Database, mergeContactWithISED } from "./lib/database.js";
import { lookupCallsign, searchCallsigns } from "./lib/callsigns.js";
import { resolveMapLocation } from "./lib/locations.js";

const publicDirectory = resolve(fileURLToPath(new URL("./public", import.meta.url)));
const database = new Database();
const port = Number.parseInt(process.env.PORT || "3000", 10);
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function sendJson(response, status, body) {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(body));
}

async function readJson(request) {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of request) {
    bytes += chunk.length;
    if (bytes > 64_000) {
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
  if (request.method === "GET" && url.pathname === "/api/callsigns/suggest") {
    const query = (url.searchParams.get("q") || "").trim();
    if (query.length < 2) return sendJson(response, 200, { records: [], warning: null });

    const local = database.listContacts(query).slice(0, 8).map((record) => ({
      ...record,
      source: "local",
    }));
    let remote = [];
    let warning = null;
    try {
      remote = await searchCallsigns(query);
    } catch (error) {
      console.error(error);
      warning = "ISED lookup is unavailable. Local records are still searchable.";
    }

    const records = new Map(local.map((record) => [record.callsign, { ...record, source: "local" }]));
    for (const record of remote) {
      records.set(record.callsign, {
        ...mergeContactWithISED(records.get(record.callsign) || {}, record),
        source: "ISED",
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
      ? { deleted: true, deletedQsoCount: result.deletedQsoCount }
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
    let warning = null;
    const records = await Promise.all(contacts.map(async (contact) => {
      const matchingQsos = qsos.filter((qso) => qso.contactId === contact.id);
      let record = contact;
      let source = "local";
      try {
        const directory = await lookupCallsign(contact.callsign);
        if (directory) {
          record = mergeContactWithISED(contact, directory);
          source = "ISED";
        }
      } catch (error) {
        console.error(error);
        warning = "Some ISED details could not be refreshed. Saved details are shown instead.";
      }
      return {
        ...record,
        source,
        qsoCount: matchingQsos.length,
        firstLoggedAt: matchingQsos.at(-1)?.occurredAt || null,
        lastLoggedAt: matchingQsos[0]?.occurredAt || null,
      };
    }));
    return sendJson(response, 200, { records, warning });
  }

  if (request.method === "GET" && url.pathname === "/api/qsos") {
    return sendJson(response, 200, { records: database.listQsos() });
  }

  if (request.method === "POST" && url.pathname === "/api/qsos") {
    const input = await readJson(request);
    const submitted = { ...input };
    const callsign = typeof input.callsign === "string" ? input.callsign.trim().toUpperCase() : "";
    let directory = null;
    let warning = null;
    if (callsign) {
      try {
        directory = await lookupCallsign(callsign);
        if (directory) {
          Object.assign(input, mergeContactWithISED(input, directory));
        }
      } catch (error) {
        console.error(error);
        warning = "The QSO was saved, but ISED contact details could not be checked.";
      }
    }
    input.mapLocation = resolveMapLocation(submitted, directory);
    const qso = database.createQso(input);
    return sendJson(response, 201, { qso, warning });
  }

  const deleteMatch = request.method === "DELETE" && url.pathname.match(/^\/api\/qsos\/([^/]+)$/);
  if (deleteMatch) {
    const removed = database.deleteQso(decodeURIComponent(deleteMatch[1]));
    return sendJson(response, removed ? 200 : 404, removed ? { deleted: true } : { error: "QSO not found" });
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
