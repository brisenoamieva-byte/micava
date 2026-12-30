import { expect, test } from "./helpers";

test("offline shows the offline page and no visited page is stored", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Second load: now the worker is in control and sees the navigation.
  await page.reload();
  await page.goto("/login?code=secret");

  const stored = await page.evaluate(async () => {
    const paths: string[] = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const url = new URL(req.url);
        paths.push(url.pathname + url.search);
      }
    }
    return paths;
  });
  expect(stored).toContain("/offline");
  const pages = stored.filter(
    (p) => !/^\/(_next\/static|icons|brand|apple-touch-icon)/.test(p) && p !== "/offline"
  );
  expect(pages).toEqual([]);

  await context.setOffline(true);
  await page.goto("/privacidad");
  await expect(page.locator("h1")).toHaveText(/offline/i);
  await context.setOffline(false);
});

test("unknown URLs get the Cavatale 404", async ({ page }) => {
  const res = await page.goto("/no-existe");
  expect(res?.status()).toBe(404);
  await expect(page.locator("h1")).toHaveText(/page not found|página no encontrada/i);
});
