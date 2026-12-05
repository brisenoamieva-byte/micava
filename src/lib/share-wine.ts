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
