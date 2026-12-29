import { expect, test } from "@playwright/test";

async function tabTo(page, selector, maximumTabs = 30) {
  for (let count = 1; count <= maximumTabs; count += 1) {
    await page.keyboard.press("Tab");
    if (await page.locator(selector).evaluate((element) => element === document.activeElement)) {
      return count;
    }
  }
  throw new Error(`Keyboard focus did not reach ${selector} within ${maximumTabs} tabs.`);
}

test("a QSO can be logged with the keyboard and focus returns to callsign", async ({
  page,
}, testInfo) => {
  const startedAt = Date.now();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  const tabCount = await page.locator("#callsignInput").evaluate((element) =>
    element === document.activeElement ? 0 : 1,
  );
  if (tabCount) await tabTo(page, "#callsignInput");
  await expect(page.locator("#callsignInput")).toBeFocused();
  await page.keyboard.type("VX1E2E");
  await page.keyboard.press("Control+Enter");

  await expect(page.locator("#formMessage")).toHaveClass(/success|warning/);
  await expect(page.locator("#callsignInput")).toBeFocused();
  await expect(page.locator("#qsoList")).toContainText("VX1E2E");
  expect(pageErrors).toEqual([]);

  const durationMs = Date.now() - startedAt;
  expect(durationMs).toBeLessThan(10_000);
  console.log(JSON.stringify({
    project: testInfo.project.name,
    durationMs,
    tabActions: tabCount,
    submitActions: 2,
    errors: pageErrors.length,
  }));
});

test("Enter selects a suggestion without saving the QSO", async ({ page }, testInfo) => {
  const callsign = testInfo.project.name === "phone" ? "VE9PHN" : "VE9DES";
  const query = callsign.slice(0, 4);
  await page.route("**/api/callsigns/suggest?*", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({
      records: [{
        callsign,
        name: "Suggestion Operator",
        city: "Moncton",
        province: "NB",
        country: "Canada",
        source: "ISED",
      }],
      warning: null,
    }),
  }));
  await page.goto("/");
  await page.locator("#callsignInput").fill(query);
  await expect(page.locator("#suggestions")).toBeVisible();
  await page.locator("#callsignInput").press("Enter");

  await expect(page.locator("#callsignInput")).toHaveValue(callsign);
  await expect(page.locator("#lookupProvenance")).toContainText("ISED");
  await expect(page.locator("#qsoList")).not.toContainText(callsign);
  await expect(page.locator("#qsoForm [name='name']")).toHaveValue("Suggestion Operator");

  await page.locator("#callsignInput").press("Control+Enter");
  await expect(page.locator("#qsoList")).toContainText(callsign);
});
