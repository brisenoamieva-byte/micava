import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./helpers";

const PAGES = ["/", "/try", "/login", "/privacidad", "/terminos", "/offline"];

test.describe("accessibility", () => {
  for (const path of PAGES) {
    test(`${path} has no critical or serious axe violations`, async ({ page }) => {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations
        .filter((v) => v.impact === "critical" || v.impact === "serious")
        .map((v) => ({
          id: v.id,
          impact: v.impact,
          nodes: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
        }));
      expect(blocking).toEqual([]);
    });
  }
});
