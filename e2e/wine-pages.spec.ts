import AxeBuilder from "@axe-core/playwright";
import { collectConsoleErrors, expect, test } from "./helpers";

const WINE = "/w/podere-414-morellino-2023";

test("a wine page shows the story and leads to /try", async ({ page }) => {
  const errors = collectConsoleErrors(page);
  const res = await page.goto(WINE);
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText("Why is this wine called 414?");
  await expect(page.locator('a[href="/try"]')).toBeVisible();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    `https://cavatale.com${WINE}`
  );
  await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(1);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth
  );
  expect(overflow).toBeLessThanOrEqual(0);
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

for (const path of ["/w", WINE]) {
  test(`${path} has no critical or serious axe violations`, async ({ page }) => {
    await page.goto(path);
    const { violations } = await new AxeBuilder({ page }).analyze();
    expect(
      violations.filter((v) => v.impact === "critical" || v.impact === "serious")
    ).toEqual([]);
  });
}

test("unreviewed wines are 404, and crawlers get a sitemap", async ({ request }) => {
  expect((await request.get("/w/otro-vino-2020")).status()).toBe(404);
  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Sitemap: https://cavatale.com/sitemap.xml");
  const map = await (await request.get("/sitemap.xml")).text();
  expect(map).toContain(`https://cavatale.com${WINE}`);
});
