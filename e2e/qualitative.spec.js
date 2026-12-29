import { expect, test } from "@playwright/test";

async function closeOpenNetSessions(request) {
  const response = await request.get("/api/net-sessions");
  const { records } = await response.json();
  for (const session of records.filter((record) =>
    ["active", "paused"].includes(record.status),
  )) {
    await request.patch(`/api/net-sessions/${session.id}/end`);
  }
}

async function openNetSetup(page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Net mode" }).click();
  if (!(await page.locator("#netSetup").isVisible())) {
    await page.getByRole("button", { name: "Start another session" }).click();
  }
}

test.beforeEach(async ({ request }) => closeOpenNetSessions(request));
test.afterEach(async ({ request }) => closeOpenNetSessions(request));

test("the shared page shell fills the viewport", async ({ page }) => {
  for (const path of ["/", "/map", "/directory", "/lookup"]) {
    await page.goto(path);

    const dimensions = await page.evaluate(() => ({
      viewportHeight: window.visualViewport?.height ?? window.innerHeight,
      bodyHeight: document.body.getBoundingClientRect().height,
      bodyBottom: document.body.getBoundingClientRect().bottom,
      footerBottom: document.querySelector("footer").getBoundingClientRect().bottom,
    }));

    expect(dimensions.bodyHeight).toBeGreaterThanOrEqual(dimensions.viewportHeight - 1);
    expect(Math.abs(dimensions.bodyBottom - dimensions.footerBottom)).toBeLessThanOrEqual(1);
  }
});

test("the logger reflows at 400 percent without horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto("/");

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  await expect(page.getByRole("textbox", { name: "Callsign" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log contact" })).toBeVisible();
});

test("reduced motion and slow Net confirmation keep the logger usable", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openNetSetup(page);
  await page.locator("#netFrequencyInput").fill("146.520 MHz");
  await page.locator("#netBandInput").fill("2m");
  await page.locator("#netRadioModeInput").fill("FM");
  await page.getByRole("button", { name: "Start session" }).click();
  await expect(page.getByText("NET SESSION ACTIVE")).toBeVisible();
  await page.locator("#callsignInput").fill("VA9BURST");
  await page.getByRole("button", { name: "Log check-in" }).click();
  await expect(page.locator("#callsignInput")).toBeFocused();
  await expect(page.locator("#callsignInput")).toHaveValue("");
  await expect(page.locator("#netSessionBanner")).toBeVisible();
  await expect(page.locator(".qso-card").filter({ hasText: "VA9BURST" }).locator(".qso-mode").first()).toHaveText("FM");
});

test("a paused Net cannot accept new check-ins", async ({ page, request }) => {
  await openNetSetup(page);
  await page.locator("#netFrequencyInput").fill("146.550 MHz");
  await page.locator("#netBandInput").fill("2m");
  await page.locator("#netRadioModeInput").fill("FM");
  await page.getByRole("button", { name: "Start session" }).click();
  await page.getByRole("button", { name: "Pause" }).click();

  await expect(page.getByText("NET SESSION PAUSED", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log check-in" })).toBeDisabled();
  const before = (await (await request.get("/api/qsos")).json()).records.length;
  const rejected = await request.post("/api/qsos", {
    data: {
      callsign: "VE9WAIT",
      occurredAt: new Date().toISOString(),
      entryMode: "net",
      netSessionId: (await (await request.get("/api/net-sessions")).json())
        .records.find((session) => session.status === "paused").id,
    },
  });
  expect(rejected.status()).toBe(400);
  const after = (await (await request.get("/api/qsos")).json()).records.length;
  expect(after).toBe(before);
});
