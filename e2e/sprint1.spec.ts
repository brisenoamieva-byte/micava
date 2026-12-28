import { expect, test } from "./helpers";

test.describe("sprint 1 growth", () => {
  test("/try loads signed out with the demo cellar and a scan button", async ({
    page,
  }) => {
    const res = await page.goto("/try");
    expect(res?.status()).toBe(200);
    expect(page.url()).toContain("/try");

    await expect(page.locator("h1")).toBeVisible();
    await expect(
      page.getByRole("heading", {
        name: /This is what your cellar looks like|Así se ve tu cava/,
      })
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Nebbia/ }).first()).toBeVisible();
    await expect(
      page.locator("button", { hasText: /Take photo|Tomar foto/ })
    ).toBeVisible();
  });

  test("/registro shows the invite code as optional", async ({ page }) => {
    await page.goto("/registro?lang=es");
    const code = page.locator("#invite-code");

    // CI builds without Supabase, so the form is replaced by the setup notice.
    if ((await code.count()) === 0) {
      await expect(
        page.getByText(/Falta configurar Supabase|Supabase isn’t configured/)
      ).toBeVisible();
      return;
    }

    await expect(code).toBeVisible();
    await expect(page.getByText("Código de invitación (opcional)")).toBeVisible();
    await expect(page.getByText(/Agrégalo \(opcional\)/)).toBeVisible();
    expect(await code.evaluate((el) => (el as HTMLInputElement).required)).toBe(
      false
    );
    await expect(code).not.toHaveAttribute("required");
  });

  test("/ shows Start free and does not require an invite", async ({ page }) => {
    await page.goto("/?lang=es");
    await expect(
      page.getByRole("link", { name: "Empieza gratis" }).first()
    ).toBeVisible();

    await page.goto("/?lang=en");
    await expect(
      page.getByRole("link", { name: "Start free" }).first()
    ).toBeVisible();

    const body = await page.locator("body").innerText();
    expect(body).not.toMatch(
      /necesitas (un )?código|invite required|código obligatorio|requires an invite/i
    );
  });

  test("an unknown public handle returns 404 when lookup is available", async ({ page }) => {
    const res = await page.goto("/u/zz-missing-handle-s16");
    const status = res?.status() ?? 0;
    expect([200, 404]).toContain(status);

    if (status === 404) {
      await expect(page.locator("h1")).toHaveText(
        /Cellar not found|Cava no encontrada/
      );
      return;
    }

    // CI builds without Supabase cannot look the handle up, so the page
    // stays on the existing unavailable state instead of a false cellar.
    await expect(
      page.getByText(
        /This cellar isn’t available right now|Esta cava no está disponible/
      )
    ).toBeVisible();
  });
});
