import type { Wine } from "@/lib/types";
import { formatPrice, formatCavataleRating } from "@/lib/wines";

export const CAVATALE_URL = "https://cavatale.com";
export const CAVATALE_REGISTRO_URL = `${CAVATALE_URL}/registro`;

/** Registro link that pre-fills the invite code field. */
export function buildRegistroInviteUrl(inviteCode?: string | null): string {
  const code = inviteCode?.trim().toUpperCase();
  if (!code) return CAVATALE_REGISTRO_URL;
  return `${CAVATALE_REGISTRO_URL}?codigo=${encodeURIComponent(code)}`;
}

/** Short WhatsApp invite — code first, then one tap link (pre-filled). */
export function buildInviteFriendText(inviteCode?: string | null): string {
  const code = inviteCode?.trim().toUpperCase();
  if (code) {
    return [
      `Te invito a Cavatale.`,
      "",
      `Tu código: ${code}`,
      "",
      `Entra aquí (ya va con tu código):`,
      buildRegistroInviteUrl(code),
    ].join("\n");
  }
  return [
    `Te invito a Cavatale — es gratis.`,
    "",
    `Crea tu cava aquí:`,
    CAVATALE_REGISTRO_URL,
  ].join("\n");
}

/** Open WhatsApp with a ready-to-send message (mobile + desktop web). */
export function openWhatsAppWithText(text: string): void {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

export type ShareDiscovery = {
  story?: string | null;
  curiosity?: string | null;
  talkHook?: string | null;
};

/** WhatsApp-friendly plain text: bottle + story hooks + brand link. */
export function buildWineShareText(
  wine: Pick<
    Wine,
    | "name"
    | "winery"
    | "vintage"
    | "region"
    | "cavataleRating"
    | "price"
    | "priceCurrency"
    | "slot"
    | "kimiSummary"
    | "kimiCuriosity"
    | "kimiTalkHook"
  >,
  discovery?: ShareDiscovery
): string {
  const story = discovery?.story ?? wine.kimiSummary;
  const curiosity = discovery?.curiosity ?? wine.kimiCuriosity;
  const talkHook = discovery?.talkHook ?? wine.kimiTalkHook;

  const ratingLine =
    wine.cavataleRating != null
      ? `Cavatale ${formatCavataleRating(wine.cavataleRating)} · ${formatPrice(wine.price, wine.priceCurrency)}`
      : formatPrice(wine.price, wine.priceCurrency);

  const lines = [
    wine.name,
    [wine.winery, wine.vintage, wine.region].filter(Boolean).join(" · "),
    ratingLine,
    wine.slot ? `Ubicación: ${wine.slot}` : null,
    story ? `\n${story}` : null,
    curiosity ? `\nDato curioso: ${curiosity}` : null,
    talkHook ? `\nPara la mesa: ${talkHook}` : null,
    `\n${CAVATALE_URL}`,
  ].filter((line): line is string => Boolean(line));

  return lines.join("\n");
}

/** Short “at the table” share — hook + one pairing + brand. */
export function buildMesaShareText(
  wine: Pick<
    Wine,
    | "name"
    | "winery"
    | "vintage"
    | "kimiTalkHook"
    | "kimiCuriosity"
    | "kimiPairings"
    | "slot"
  >
): string {
  const pairing = wine.kimiPairings?.[0];
  return [
    wine.name,
    [wine.winery, wine.vintage].filter(Boolean).join(" · "),
    wine.slot ? `Hueco ${wine.slot}` : null,
    wine.kimiTalkHook ? `\n${wine.kimiTalkHook}` : null,
    wine.kimiCuriosity ? `\nDato: ${wine.kimiCuriosity}` : null,
    pairing ? `\nMesa: ${pairing}` : null,
    `\n${CAVATALE_URL}`,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

/** Short WhatsApp-friendly invite to a public cellar link. */
export function buildPublicCellarShareText(url: string): string {
  return [`Te comparto mi cava en Cavatale.`, "", url].join("\n");
}

export async function shareOrCopyText(
  text: string,
  title?: string
): Promise<"shared" | "copied" | "cancelled"> {
  try {
    if (typeof navigator !== "undefined" && navigator.share) {
      await navigator.share({ title: title ?? "Cavatale", text });
      return "shared";
    }
  } catch (e) {
    // User dismissed the sheet — not an error.
    if (e instanceof DOMException && e.name === "AbortError") {
      return "cancelled";
    }
  }

  try {
    await navigator.clipboard.writeText(text);
    return "copied";
  } catch {
    return "cancelled";
  }
}
