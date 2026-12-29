import { rm } from "node:fs/promises";

await rm(process.env.DATA_FILE, { force: true });
await import("../server.js");
