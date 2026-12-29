import assert from "node:assert/strict";
import { test } from "node:test";
import { setFeedback } from "../public/ui.js";

function fakeElement() {
  return {
    textContent: "",
    classList: {
      values: new Set(),
      add(value) { this.values.add(value); },
      remove(...values) { values.forEach((value) => this.values.delete(value)); },
    },
    attributes: new Map(),
    setAttribute(name, value) { this.attributes.set(name, value); },
    removeAttribute(name) { this.attributes.delete(name); },
  };
}

test("feedback centralizes message, state, and busy state", () => {
  const element = fakeElement();

  setFeedback(element, "Saving…", "loading", { busy: true });
  assert.equal(element.textContent, "Saving…");
  assert.deepEqual([...element.classList.values], ["loading"]);
  assert.equal(element.attributes.get("aria-busy"), "true");

  setFeedback(element, "Saved", "success");
  assert.equal(element.textContent, "Saved");
  assert.deepEqual([...element.classList.values], ["success"]);
  assert.equal(element.attributes.has("aria-busy"), false);
});
