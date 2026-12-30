// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { UnsavedBottleFacts } from "@/components/UnsavedBottleFacts";
import { LocaleProvider } from "@/lib/i18n";
import type { KimiResearch } from "@/lib/kimi-research";
import { MoneyProvider } from "@/lib/money-provider";

it("shows a plain price note, never the lookup's own notes", () => {
  const identity = { name: "Diablo", winery: "", country: "", region: "", type: "Tinto", grape: "", aging: "", vintage: null };
  const research = { kimiPrice: 445, kimiPriceCurrency: "MXN", kimiPriceSource: "local", kimiPriceNotes: "Match exacto, sin crianza" } as unknown as KimiResearch;
  render(
    <LocaleProvider>
      <MoneyProvider>
        <UnsavedBottleFacts identity={identity} research={research} />
      </MoneyProvider>
    </LocaleProvider>
  );
  expect(screen.queryByText(/Match exacto/)).toBeNull();
  expect(screen.getByText(/It may vary|Puede variar/)).toBeTruthy();
});
