import { shareOrCopyText } from "@/lib/share-wine";
import type { ShareCardInput } from "@/lib/share-card-request";

export type ShareCardOutcome = "shared" | "cancelled" | "downloaded" | "failed";

/** File-name slug for the downloaded card. */
export function shareCardSlug(name: string): string {
  const slug = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return slug || "vino";
}

export async function createShareCardFile(
  input: Partial<ShareCardInput> & { name: string }
): Promise<File> {
  const res = await fetch("/api/share-card", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });
  if (!res.ok) throw new Error("share-card");
  const blob = await res.blob();
  if (!blob.size) throw new Error("share-card");
  return new File([blob], `cavatale-${shareCardSlug(input.name)}.png`, {
    type: "image/png",
  });
}

function downloadFile(file: File) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Share the story card as an image. Falls back to download + copy.
 * Never throws.
 */
export async function shareWineCard(
  input: Partial<ShareCardInput> & { name: string },
  opts: { text: string; title: string }
): Promise<ShareCardOutcome> {
  let file: File;
  try {
    file = await createShareCardFile(input);
  } catch {
    return "failed";
  }

  if (
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function"
  ) {
    const payload = { files: [file], text: opts.text, title: opts.title };
    try {
      const allowed =
        typeof navigator.canShare !== "function" || navigator.canShare(payload);
      if (allowed) {
        await navigator.share(payload);
        return "shared";
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") {
        return "cancelled";
      }
    }
  }

  try {
    downloadFile(file);
    await shareOrCopyText(opts.text, opts.title);
    return "downloaded";
  } catch {
    return "failed";
  }
}
