import { collectConsoleErrors, expect, test } from "./helpers";

test.describe("landing", () => {
  test("renders the hero and the auth entry points", async ({ page }) => {
    const errors = collectConsoleErrors(page);
    await page.goto("/");

    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator('a[href^="/registro"]').first()).toBeAttached();
    await expect(page.locator('a[href^="/login"]').first()).toBeAttached();
    await expect(page.locator('link[rel="manifest"]')).toHaveCount(1);

    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });

  test("serves the web app manifest", async ({ request }) => {
    const res = await request.get("/manifest.webmanifest");
    expect(res.status()).toBe(200);
    const manifest = (await res.json()) as { short_name?: string };
    expect(manifest.short_name).toBe("Cavatale");
  });

  test("serves the service worker", async ({ request }) => {
    const res = await request.get("/sw.js");
    expect(res.status()).toBe(200);
  });
});
