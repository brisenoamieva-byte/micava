import type { Wine } from "@/lib/types";
import { formatCavataleRating } from "@/lib/wines";
import { formatAsDisplay } from "@/lib/money";

export const CAVATALE_URL = "https://cavatale.com";
export const CAVATALE_REGISTRO_URL = `${CAVATALE_URL}/registro`;
/** Signup CTA on a public cellar page. */
export const PUBLIC_SIGNUP_HREF = "/registro?from=public&utm_source=public_cellar";

function uiLocale(locale?: string | null): "es" | "en" {
  return locale === "es" ? "es" : "en";
}

/** Brand link at the end of WhatsApp shares, tagged by share type. */
export function buildShareBrandUrl(campaign: "wine" | "mesa"): string {
  const params = new URLSearchParams({
    utm_source: "whatsapp",
    utm_medium: "share",
    utm_campaign: campaign,
  });
  return `${CAVATALE_URL}/?${params.toString()}`;
}

/** Public cellar link for sharing/copying (the on-screen preview stays clean). */
export function withCellarShareParams(url: string, handle: string): string {
  const params = new URLSearchParams({
    ref: handle,
    utm_source: "whatsapp",
    utm_medium: "share",
    utm_campaign: "cellar",
  });
  return `${url}${url.includes("?") ? "&" : "?"}${params.toString()}`;
}

/** Registro link that pre-fills the invite code and opens in the sharer's language. */
export function buildRegistroInviteUrl(
  inviteCode?: string | null,
  locale?: string | null
): string {
  const code = inviteCode?.trim().toUpperCase();
  const lang = uiLocale(locale);
  const params = new URLSearchParams({ lang });
  if (code) params.set("codigo", code);
  params.set("utm_source", "invite");
  params.set("utm_medium", "whatsapp");
  return `${CAVATALE_REGISTRO_URL}?${params.toString()}`;
}

/** Short WhatsApp invite — code first, then one tap link (pre-filled). */
export function buildInviteFriendText(
  inviteCode?: string | null,
  locale?: string | null
): string {
  const code = inviteCode?.trim().toUpperCase();
  const en = uiLocale(locale) === "en";
  if (code) {
    return [
      en ? `You're invited to Cavatale.` : `Te invito a Cavatale.`,
      "",
      en ? `Your code: ${code}` : `Tu código: ${code}`,
      "",
      en
        ? `Open this link (your code is already in it):`
        : `Entra aquí (ya va con tu código):`,
      buildRegistroInviteUrl(code, locale),
    ].join("\n");
  }
  return [
    en ? `You're invited to Cavatale. It's free.` : `Te invito a Cavatale — es gratis.`,
    "",
    en ? `Create your cellar here:` : `Crea tu cava aquí:`,
    buildRegistroInviteUrl(null, locale),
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
  discovery?: ShareDiscovery,
  locale?: string | null
): string {
  const story = discovery?.story ?? wine.kimiSummary;
  const curiosity = discovery?.curiosity ?? wine.kimiCuriosity;
  const talkHook = discovery?.talkHook ?? wine.kimiTalkHook;

  const ratingLine =
    wine.cavataleRating != null
      ? `Cavatale ${formatCavataleRating(wine.cavataleRating)} · ${formatAsDisplay(wine.price, wine.priceCurrency)}`
      : formatAsDisplay(wine.price, wine.priceCurrency);

  const en = uiLocale(locale) === "en";
  const lines = [
    wine.name,
    [wine.winery, wine.vintage, wine.region].filter(Boolean).join(" · "),
    ratingLine,
    wine.slot ? `${en ? "Place" : "Ubicación"}: ${wine.slot}` : null,
    story ? `\n${story}` : null,
    curiosity ? `\n${en ? "Curious fact" : "Dato curioso"}: ${curiosity}` : null,
    talkHook ? `\n${en ? "For the table" : "Para la mesa"}: ${talkHook}` : null,
    `\n${buildShareBrandUrl("wine")}`,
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
    | "cavataleRating"
    | "kimiTalkHook"
    | "kimiCuriosity"
    | "kimiPairings"
    | "slot"
  >,
  locale?: string | null
): string {
  const en = uiLocale(locale) === "en";
  const pairing = wine.kimiPairings?.[0];
  const ratingLine =
    wine.cavataleRating != null
      ? `Cavatale ${formatCavataleRating(wine.cavataleRating)}`
      : null;
  return [
    wine.name,
    [wine.winery, wine.vintage].filter(Boolean).join(" · "),
    ratingLine,
    wine.slot ? `${en ? "Slot" : "Hueco"} ${wine.slot}` : null,
    wine.kimiTalkHook ? `\n${wine.kimiTalkHook}` : null,
    wine.kimiCuriosity ? `\n${en ? "Note" : "Dato"}: ${wine.kimiCuriosity}` : null,
    pairing ? `\n${en ? "Table" : "Mesa"}: ${pairing}` : null,
    `\n${buildShareBrandUrl("mesa")}`,
  ]
    .filter((line): line is string => Boolean(line))
    .join("\n");
}

/** Short WhatsApp-friendly invite to a public cellar link. */
export function buildPublicCellarShareText(
  url: string,
  locale?: string | null
): string {
  const line =
    uiLocale(locale) === "en"
      ? `Here's my cellar on Cavatale.`
      : `Te comparto mi cava en Cavatale.`;
  return [line, "", url].join("\n");
}

export type ShareOutcome = "shared" | "copied" | "cancelled" | "text-only";

function dataUrlToFile(dataUrl: string, filename: string): File | null {
  try {
    const comma = dataUrl.indexOf(",");
    if (!dataUrl.startsWith("data:") || comma < 0) return null;
    const meta = dataUrl.slice(5, comma);
    const mime = meta.split(";")[0] || "image/jpeg";
    const raw = dataUrl.slice(comma + 1);
    const binary = meta.includes("base64") ? atob(raw) : decodeURIComponent(raw);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const ext = mime.includes("png")
      ? "png"
      : mime.includes("webp")
        ? "webp"
        : "jpg";
    const name = filename.includes(".") ? filename : `${filename}.${ext}`;
    return new File([bytes], name, { type: mime });
  } catch {
    return null;
  }
}

async function sourceToFile(
  source: string,
  filename: string
): Promise<File | null> {
  if (source.startsWith("data:")) return dataUrlToFile(source, filename);
  try {
    const res = await fetch(source);
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.size) return null;
    const type = blob.type.startsWith("image/") ? blob.type : "image/jpeg";
    const ext = type.includes("png") ? "png" : "jpg";
    const name = filename.includes(".") ? filename : `${filename}.${ext}`;
    return new File([blob], name, { type });
  } catch {
    return null;
  }
}

/**
 * Share text plus label photos. Phones that support the share sheet
 * (WhatsApp included) receive the image. Otherwise the text still goes out.
 */
export async function shareTextWithImages(opts: {
  text: string;
  title?: string;
  images?: Array<string | null | undefined>;
}): Promise<ShareOutcome> {
  const sources = (opts.images ?? []).filter(
    (src): src is string => Boolean(src && src.trim())
  );
  const files: File[] = [];
  const remote: string[] = [];
  sources.forEach((src, i) => {
    if (src.startsWith("data:")) {
      const file = dataUrlToFile(src, `etiqueta-${i + 1}`);
      if (file) files.push(file);
    } else {
      remote.push(src);
    }
  });

  const title = opts.title?.trim() || "Cavatale";
  // Data-URL photos must be shared before any await, or iOS drops the tap.
  if (
    files.length > 0 &&
    remote.length === 0 &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    const payload = { title, text: opts.text, files };
    try {
      const allowed =
        typeof navigator.canShare !== "function" ||
        navigator.canShare(payload);
      if (allowed) {
        await navigator.share(payload);
        return "shared";
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  for (let i = 0; i < remote.length; i++) {
    const file = await sourceToFile(remote[i], `etiqueta-${files.length + 1}`);
    if (file) files.push(file);
  }

  if (
    files.length > 0 &&
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    const payload = { title, text: opts.text, files };
    try {
      const allowed =
        typeof navigator.canShare !== "function" ||
        navigator.canShare(payload);
      if (allowed) {
        await navigator.share(payload);
        return "shared";
      }
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  const textResult = await shareOrCopyText(opts.text, title);
  if (files.length > 0 && (textResult === "shared" || textResult === "copied")) {
    return "text-only";
  }
  return textResult;
}

export async function shareOrCopyText(
  text: string,
  title?: string
): Promise<ShareOutcome> {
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
