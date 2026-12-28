import { expect, test } from "./helpers";

test("offline page is static and bilingual", async ({ page }) => {
  const res = await page.goto("/offline");
  expect(res?.status()).toBe(200);
  await expect(page.locator("h1")).toHaveText(/offline/i);
  await expect(page.locator('[lang="es"]')).toContainText("Sin conexión");
});
