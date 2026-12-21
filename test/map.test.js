import assert from "node:assert/strict";
import { test } from "node:test";
import { maidenheadToCoordinates, targetForQso } from "../public/map.js";

test("Maidenhead locators produce their square's center coordinates", () => {
  assert.deepEqual(maidenheadToCoordinates("JJ00aa"), [
    0.020833333333333332,
    0.041666666666666664,
  ]);
  assert.equal(maidenheadToCoordinates("invalid"), null);
});

test("map targets require a city for address-based locations", () => {
  assert.equal(targetForQso({
    province: "NS",
    address: "123 Main Street",
  }), null);
  assert.equal(targetForQso({
    province: "NS",
    city: "",
    mapLocation: { source: "custom", query: "NS, Canada", label: "NS · Canada" },
  }), null);
  assert.deepEqual(targetForQso({
    city: "Halifax",
    mapLocation: { source: "custom", query: "Halifax, NS", label: "Halifax · NS" },
  }), {
    source: "custom",
    query: "Halifax, NS",
    label: "Halifax · NS",
  });
});
