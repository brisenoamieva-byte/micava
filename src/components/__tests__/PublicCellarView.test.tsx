// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PublicCellarView } from "@/components/PublicCellarView";
import { LocaleProvider } from "@/lib/i18n";
import type { NetworkProfile, PublicWine } from "@/lib/network";

vi.mock("@/lib/telemetry", async (original) => ({
  ...(await original<typeof import("@/lib/telemetry")>()),
  track: vi.fn(),
}));

const profile: NetworkProfile = {
  id: "u1",
  display_name: "Ana",
  public_handle: "ana",
  country: null,
  city: null,
  bio: null,
  network_visible: true,
  cava_public: true,
  network_updated_at: null,
};

const bottle = (over: Partial<PublicWine>): PublicWine => ({
  id: "w1",
  user_id: "u1",
  country: "España",
  region: "Toro",
  type: "Tinto",
  winery: "San Román",
  name: "Prima",
  aging: "",
  grape: "Tempranillo",
  vintage: 2020,
  vivino: null,
  cavatale_rating: 3.5,
  ...over,
});

const wines = [
  bottle({ id: "a" }),
  bottle({ id: "b" }),
  bottle({
    id: "c",
    name: "Morellino",
    winery: "Podere 414",
    country: "Italia",
    cavatale_rating: 3.8,
    kimi_summary: "La granja número 414 de la Maremma.",
    kimi_talk_hook: "¿Por qué se llama 414?",
    kimi_pairings: JSON.stringify({ dishes: [], sources: [{ title: "Podere 414", url: "https://podere414.it/" }] }),
  }),
];

const show = (props: Partial<Parameters<typeof PublicCellarView>[0]> = {}) =>
  render(
    <LocaleProvider>
      <PublicCellarView profile={profile} wines={wines} showSignupCta {...props} />
    </LocaleProvider>
  );

afterEach(cleanup);

describe("PublicCellarView", () => {
  it("opens with the owner and the best story", () => {
    show();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("Ana");
    expect(screen.getAllByRole("heading", { level: 3 })[0].textContent).toBe(
      "¿Por qué se llama 414?"
    );
  });

  it("hides a story that has no sources", () => {
    const { container } = show({ wines: [bottle({ kimi_summary: "La fundó un duque." })] });
    expect(container.textContent).not.toContain("duque");
  });

  it("invites a visitor once, starting with /try", () => {
    show();
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["https://podere414.it/", "/try", "/registro?from=public&utm_source=public_cellar"]);
  });

  it("does not invite someone who already has an account", () => {
    show({ showSignupCta: false });
    const hrefs = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["https://podere414.it/"]);
  });

  it("lists two bottles of one wine as one line", () => {
    show();
    const spain = screen.getByRole("heading", { name: /Spain/ }).closest("section")!;
    expect(within(spain).getAllByRole("listitem")).toHaveLength(1);
    expect(within(spain).getByText(/2 bottles/)).toBeTruthy();
  });

  it("keeps different vintages apart", () => {
    show({ wines: [bottle({ id: "a" }), bottle({ id: "b", vintage: 2019 })] });
    const spain = screen.getByRole("heading", { name: /Spain/ }).closest("section")!;
    expect(within(spain).getAllByRole("listitem")).toHaveLength(2);
  });

  it("handles an empty cellar without Spanish filler or a made-up average", () => {
    const { container } = show({ wines: [] });
    expect(container.textContent).toContain("no public bottles yet");
    expect(container.textContent).not.toMatch(/Sin ubicación|average|—/);
  });
});
