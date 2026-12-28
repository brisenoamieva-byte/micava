import { expect, test } from "./helpers";

const PAGES = ["/login", "/registro", "/try", "/recuperar", "/privacidad", "/terminos"];

test.describe("public pages", () => {
  for (const path of PAGES) {
    test(`${path} responds and shows its heading`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toBeVisible();
    });
  }
});
