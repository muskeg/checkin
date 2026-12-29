import { expect, test } from "@playwright/test";

test("the quick path is available without scrolling on a phone", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "Phone-specific layout check.");
  await page.goto("/");

  await expect(page.locator("#callsignInput")).toBeFocused();
  const viewport = page.viewportSize();
  const callsignBox = await page.locator("#callsignInput").boundingBox();
  const saveBox = await page.locator("#saveButton").boundingBox();
  const activityBox = await page.locator("#activityPanel").boundingBox();

  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect(callsignBox.y).toBeGreaterThanOrEqual(0);
  expect(callsignBox.y + callsignBox.height).toBeLessThan(viewport.height);
  expect(saveBox.y).toBeGreaterThanOrEqual(0);
  expect(saveBox.y + saveBox.height).toBeLessThan(viewport.height);
  expect(activityBox.y).toBeGreaterThan(saveBox.y + saveBox.height);
  await expect(page.locator("#activityPanel")).not.toHaveAttribute("open", "");
  await expect(page.locator("#quickLogJump")).toBeHidden();
});

test("a QSO can be logged by touch with external services offline", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "phone", "Touch-specific path.");
  await page.route("https://**", (route) => route.abort("internetdisconnected"));
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  await page.goto("/");

  await page.locator("#callsignInput").tap();
  await page.locator("#callsignInput").fill("VX9OFF");
  await page.locator("#saveButton").tap();

  await expect(page.locator("#formMessage")).toHaveClass(/success|warning/);
  await expect(page.locator("#saveConfirmation")).toBeVisible();
  await expect(page.locator(".reward-toast")).toHaveCount(0);
  await expect(page.locator("#callsignInput")).toBeFocused();
  await expect(page.locator("#qsoList")).toContainText("VX9OFF");
  expect(pageErrors).toEqual([]);
});

test("operator record details stay collapsed until explicitly opened", async ({
  page,
  request,
}) => {
  const callsign = `VX${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const created = await request.post("/api/qsos", {
    data: {
      callsign,
      occurredAt: new Date().toISOString(),
    },
  });
  expect(created.ok()).toBeTruthy();

  await page.goto(`/directory?callsign=${encodeURIComponent(callsign)}`);

  const card = page.locator(`.operator-card[data-callsign="${callsign}"]`);
  const details = card.locator(".operator-record-details");
  await expect(details).not.toHaveAttribute("open", "");

  await details.locator("summary").click();
  await expect(details).toHaveAttribute("open", "");
});

test("New contact only appears after the form leaves the viewport", async ({ page }) => {
  await page.goto("/");

  await page.locator(".logbook").scrollIntoViewIfNeeded();
  await expect(page.locator("#quickLogJump")).toBeVisible();
  await page.locator("#quickLogJump").click();
  await expect(page.locator("#callsignInput")).toBeFocused();
  await expect(page.locator("#quickLogJump")).toBeHidden();
});

test("the map explains an external library outage and keeps entries reachable", async ({
  page,
  request,
}) => {
  const callsign = `VX${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  const created = await request.post("/api/qsos", {
    data: {
      callsign,
      occurredAt: new Date().toISOString(),
      gridLocator: "FN54",
    },
  });
  expect(created.ok()).toBeTruthy();
  const qso = (await created.json()).qso;

  await page.route("https://unpkg.com/**", (route) => route.abort("internetdisconnected"));
  await page.goto(`/map?view=history&qso=${encodeURIComponent(qso.id)}`);

  await expect(page.locator("#mapError")).toContainText("Map unavailable", { timeout: 8_000 });
  await expect(page.locator("#unplacedList")).toContainText(callsign);
  await expect(page.locator(`#unplacedList a[href="/?qso=${qso.id}"]`)).toHaveCount(1);
});

test("primary controls have accessible names and visible keyboard focus", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("main")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Callsign" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Log contact" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Open personalization settings" })).toBeVisible();

  const saveButton = page.getByRole("button", { name: "Log contact" });
  await saveButton.focus();
  const outline = await saveButton.evaluate((element) =>
    getComputedStyle(element).outlineStyle,
  );
  expect(outline).not.toBe("none");
});

test("light and dark theme text tokens keep accessible contrast", async ({ page }) => {
  await page.goto("/");

  const contrastRatios = async () => page.evaluate(() => {
    const root = getComputedStyle(document.documentElement);
    const value = (name) => root.getPropertyValue(name).trim();
    const luminance = (hex) => {
      const channels = hex.match(/\w\w/g).map((channel) => Number.parseInt(channel, 16) / 255);
      const linear = channels.map((channel) => channel <= 0.04045
        ? channel / 12.92
        : ((channel + 0.055) / 1.055) ** 2.4);
      return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
    };
    const ratio = (foreground, background) => {
      const first = luminance(value(foreground));
      const second = luminance(value(background));
      return (Math.max(first, second) + 0.05) / (Math.min(first, second) + 0.05);
    };
    return Object.fromEntries([
      ["ink", ratio("--ink", "--surface")],
      ["muted", ratio("--muted", "--surface")],
      ["label", ratio("--label", "--surface")],
      ["green", ratio("--green", "--surface")],
      ["warning", ratio("--warning", "--surface")],
      ["red", ratio("--red", "--surface")],
      ["primary", ratio("--primary", "--primary-text")],
    ]);
  });

  for (const theme of ["light", "dark"]) {
    if (theme === "dark") await page.getByRole("button", { name: "Switch to dark mode" }).click();
    const ratios = await contrastRatios();
    for (const [token, ratio] of Object.entries(ratios)) {
      expect(ratio, `${theme} ${token} contrast`).toBeGreaterThanOrEqual(4.5);
    }
  }
});

test("the pointer path remains usable when the optional network is slow", async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== "desktop", "Mouse-specific path.");
  await page.route("https://**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 750));
    await route.abort("internetdisconnected");
  });
  const startedAt = Date.now();
  await page.goto("/");
  await page.locator("#callsignInput").fill("VX7SLOW");
  await page.locator("#saveButton").click();
  await expect(page.locator("#formMessage")).toHaveClass(/success|warning/);

  const durationMs = Date.now() - startedAt;
  console.log(JSON.stringify({ project: testInfo.project.name, slowNetworkDurationMs: durationMs }));
  expect(durationMs).toBeLessThan(10_000);
});
