import assert from "node:assert/strict";
import { test } from "node:test";
import { maidenheadToCoordinates } from "../public/map.js";

test("Maidenhead locators produce their square's center coordinates", () => {
  assert.deepEqual(maidenheadToCoordinates("JJ00aa"), [
    0.020833333333333332,
    0.041666666666666664,
  ]);
  assert.equal(maidenheadToCoordinates("invalid"), null);
});
