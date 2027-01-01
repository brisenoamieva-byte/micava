export type PushPayload = {
  title: string;
  body: string;
  url: string;
};

export const PUSH_FOCUS_URL = "/cava?mode=stats&focus=open-tonight";

/** JSON the service worker reads from the push event. */
export function buildPushPayload(input: PushPayload): string {
  return JSON.stringify({
    title: input.title.slice(0, 80),
    body: input.body.slice(0, 180),
    url: input.url || PUSH_FOCUS_URL,
  });
}

export function parsePushPayload(raw: string): PushPayload {
  const fallback: PushPayload = {
    title: "Cavatale",
    body: "",
    url: PUSH_FOCUS_URL,
  };
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return fallback;
    }
    const row = parsed as Record<string, unknown>;
    return {
      title: typeof row.title === "string" && row.title ? row.title : fallback.title,
      body: typeof row.body === "string" ? row.body : "",
      url: typeof row.url === "string" && row.url.startsWith("/") ? row.url : fallback.url,
    };
  } catch {
    return fallback;
  }
}
