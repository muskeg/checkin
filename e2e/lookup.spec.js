import { expect, test } from "@playwright/test";

test("callsign lookup displays ISED cards without logging a contact", async ({ page, request }) => {
  await page.route("**/api/callsigns/search?*", (route) => route.fulfill({
    contentType: "application/json",
    body: JSON.stringify({
      query: "VA1AA",
      total: 2,
      limit: 50,
      offset: 0,
      records: [
        {
          callsign: "VA1AA",
          name: "Bill McFadden",
          address: "188 Millwood Drive",
          city: "Middle Sackville",
          province: "NS",
          postalCode: "B4E 2X8",
          country: "Canada",
          clubName: "Halifax Amateur Radio Club",
          clubAddress: "1 Radio Lane",
          clubCity: "Dartmouth",
          clubProvince: "NS",
          clubPostalCode: "B2Y 1A2",
          qualifications: [
            { code: "A", name: "Basic Qualification" },
            { code: "D", name: "Advanced Qualification" },
          ],
        },
        {
          callsign: "VA1AAA",
          name: "Jeffrey Taylor",
          address: "381B Pleasant Street",
          city: "Yarmouth",
          province: "NS",
          postalCode: "B5A 4H5",
          country: "Canada",
          qualifications: [{ code: "A", name: "Basic Qualification" }],
        },
      ],
    }),
  }));

  const beforeContacts = (await (await request.get("/api/contacts")).json()).records.length;
  const beforeQsos = (await (await request.get("/api/qsos")).json()).records.length;

  await page.goto("/lookup");
  await page.getByRole("searchbox", { name: "Callsign or prefix" }).fill("va1aa");
  await page.getByRole("button", { name: "Look up" }).click();

  await expect(page.locator(".lookup-card")).toHaveCount(2);
  await expect(page.locator(".lookup-card").first()).toContainText("Bill McFadden");
  await expect(page.locator(".lookup-card").first()).toContainText("188 Millwood Drive");
  await expect(page.locator(".lookup-card").first()).toContainText("Halifax Amateur Radio Club");
  await expect(page.locator(".lookup-card").first()).toContainText("Advanced Qualification");
  await expect(page).toHaveURL(/\/lookup\?q=VA1AA$/);

  const afterContacts = (await (await request.get("/api/contacts")).json()).records.length;
  const afterQsos = (await (await request.get("/api/qsos")).json()).records.length;
  expect(afterContacts).toBe(beforeContacts);
  expect(afterQsos).toBe(beforeQsos);
});
