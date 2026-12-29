import assert from "node:assert/strict";
import { test } from "node:test";
import {
  directorySearchMatches,
  normalizeDirectorySearch,
} from "../public/directory.js";

test("directory callsign search ignores accents, spacing, and suffix punctuation", () => {
  assert.equal(normalizeDirectorySearch(" VE9  René/portable "), "VE9RENEPORTABLE");
  assert.equal(directorySearchMatches({ callsign: "VE9AA/P" }, "ve9 aa"), true);
  assert.equal(directorySearchMatches({ name: "René Lévesque" }, "rene levesque"), true);
  assert.equal(directorySearchMatches({ callsign: "VE3AA", city: "Montréal" }, "montreal"), true);
  assert.equal(directorySearchMatches({ callsign: "VE3AA" }, "VA1"), false);
});
