import assert from "node:assert/strict";
import { test } from "node:test";
import {
  activeFilterLabels,
  rememberViewState,
  restoreViewPosition,
  viewHrefFor,
} from "../public/navigation.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test("navigation state keeps each view's URL and scroll position", () => {
  const storage = memoryStorage();
  const state = rememberViewState({
    storage,
    location: { pathname: "/", search: "?q=VE9&band=2m" },
    scrollY: 847,
  });

  assert.equal(viewHrefFor("/", state), "/?q=VE9&band=2m");
  assert.equal(viewHrefFor("/map", state), "/map");
  assert.equal(state["/"].scrollY, 847);
});

test("saved navigation URLs always resolve relative to the current app host", () => {
  const state = {
    "/directory": {
      href: "http://localhost:3000/directory?q=VE2JUA&callsign=VE2JUA",
    },
    "/map": {
      href: "http://localhost:3000/map?view=history&callsign=VE2JOR",
    },
  };

  assert.equal(
    viewHrefFor("/directory", state),
    "/directory?q=VE2JUA&callsign=VE2JUA",
  );
  assert.equal(
    viewHrefFor("/map", state),
    "/map?view=history&callsign=VE2JOR",
  );
  assert.equal(
    viewHrefFor("/directory", {
      "/directory": { href: "https://example.test/map?callsign=VE2JUA" },
    }),
    "/directory",
  );
});

test("position restoration only applies to the matching view URL", () => {
  const storage = memoryStorage();
  rememberViewState({
    storage,
    location: { pathname: "/directory", search: "?callsign=VA1AA" },
    scrollY: 420,
  });
  const originalRequestAnimationFrame = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = (callback) => callback();
  const positions = [];
  try {
    assert.equal(restoreViewPosition({
      storage,
      location: { pathname: "/directory", search: "?callsign=VA1AA" },
      scrollTo: (position) => positions.push(position),
    }), true);
    assert.deepEqual(positions, [{ top: 420, behavior: "auto" }]);
    assert.equal(restoreViewPosition({
      storage,
      location: { pathname: "/directory", search: "?callsign=VE9AA" },
      scrollTo: () => assert.fail("A different view state must not restore"),
    }), false);
  } finally {
    globalThis.requestAnimationFrame = originalRequestAnimationFrame;
  }
});

test("active filter labels represent product state consistently", () => {
  assert.deepEqual(activeFilterLabels({
    query: "VE9",
    period: "week",
    session: "net-1",
    band: "2m",
    mode: "FM",
  }), [
    ["query", "Search: VE9"],
    ["period", "This week"],
    ["session", "Net session"],
    ["band", "2m"],
    ["mode", "FM"],
  ]);
});
