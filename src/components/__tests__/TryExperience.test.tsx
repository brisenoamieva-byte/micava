// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ scan: vi.fn(), research: vi.fn() }));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/telemetry", () => ({ track: vi.fn() }));
vi.mock("@/lib/try-demo", async (original) => ({
  ...(await original<typeof import("@/lib/try-demo")>()),
  tryScanLabel: h.scan,
  tryResearch: h.research,
}));
vi.mock("@/components/LabelPhotoCapture", () => ({
  LabelPhotoCapture: ({ onIdentify }: { onIdentify: (urls: string[]) => void }) => (
    <button onClick={() => onIdentify(["data:image/png;base64,x"])}>scan</button>
  ),
}));
vi.mock("@/components/CurrencySwitcher", () => ({ CurrencySwitcher: () => null }));
vi.mock("@/components/UnsavedBottleFacts", () => ({ UnsavedBottleFacts: () => null }));

import { TryExperience } from "@/components/try/TryExperience";
import { LocaleProvider } from "@/lib/i18n";

const bottle = { name: "Nebbia", winery: "Casa Demo", country: "", region: "", type: "", grape: "", aging: "", vintage: 2021 };
const RETRY = /Reintentar historia|Try the story again/;

beforeEach(() => {
  h.scan.mockReset().mockResolvedValue(bottle);
  h.research.mockReset();
});

afterEach(cleanup);

const open = () => render(<LocaleProvider><TryExperience /></LocaleProvider>);

it("tries a failed story again without scanning again", async () => {
  h.research
    .mockRejectedValueOnce(new Error("busy"))
    .mockResolvedValueOnce({ kimiTalkHook: "Una historia con fuentes." });
  open();
  await userEvent.click(screen.getByText("scan"));
  expect(await screen.findByText("Nebbia · Casa Demo")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: RETRY }));
  expect(await screen.findByText("Una historia con fuentes.")).toBeTruthy();
  expect(h.scan).toHaveBeenCalledTimes(1);
  expect(h.research).toHaveBeenLastCalledWith(bottle, expect.any(String));
  expect(screen.queryByRole("button", { name: RETRY })).toBeNull();
});

it("offers no retry once the day's stories are used up", async () => {
  h.research.mockRejectedValue(Object.assign(new Error("quota"), { status: 429 }));
  open();
  await userEvent.click(screen.getByText("scan"));
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(screen.queryByRole("button", { name: RETRY })).toBeNull();
});
