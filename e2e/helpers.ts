import { test as base, type Page } from "@playwright/test";

/** Every e2e page swallows analytics so local runs never write to the real product_events. */
export const test = base.extend({
  page: async ({ page }, provide) => {
    await page.route("**/api/events", (route) => route.fulfill({ status: 204 }));
    await provide(page);
  },
});

export { expect } from "@playwright/test";

/** Collects console errors and uncaught exceptions for the page's lifetime. */
export function collectConsoleErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}
