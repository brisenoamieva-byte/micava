/** Keep in sync with supabase/migrations/024_product_events.sql. */
export const TELEMETRY_EVENTS = [
  "landing_view",
  "cta_clicked",
  "signup_started",
  "signup_completed",
  "login_completed",
  "try_opened",
  "try_scan_started",
  "try_scan_succeeded",
  "try_story_succeeded",
  "try_cta_signup_clicked",
  "scan_started",
  "scan_succeeded",
  "scan_failed",
  "barcode_scanned",
  "barcode_found",
  "barcode_not_found",
  "story_generated",
  "wine_added",
  "share_clicked",
  "share_card_created",
  "invite_link_copied",
  "public_cellar_viewed",
  "install_prompt_shown",
  "pwa_installed",
] as const;

export type TelemetryEvent = (typeof TELEMETRY_EVENTS)[number];
export type TelemetryValue = string | number | boolean | null;
export type TelemetryProps = Record<string, TelemetryValue>;

export const UTM_KEYS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_content",
] as const;
export type Attribution = Partial<
  Record<(typeof UTM_KEYS)[number] | "ref" | "referrer", string>
>;

const EVENT_SET: ReadonlySet<string> = new Set(TELEMETRY_EVENTS);
const MAX_STRING = 80;
const MAX_PROPS = 20;
const MAX_KEY = 40;
/** Never store anything that could identify a person or their bottles. */
const BLOCKED_KEY = /email|name|wine|token|message|note/i;

export function isTelemetryEvent(value: unknown): value is TelemetryEvent {
  return typeof value === "string" && EVENT_SET.has(value);
}

export function truncate(value: string, max = MAX_STRING): string {
  return value.length > max ? value.slice(0, max) : value;
}

/** Primitives only, short strings, no identifying keys. */
export function sanitizeProps(input: unknown): TelemetryProps {
  const out: TelemetryProps = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  let count = 0;
  for (const [key, value] of Object.entries(input)) {
    if (count >= MAX_PROPS) break;
    if (!key || key.length > MAX_KEY || BLOCKED_KEY.test(key)) continue;
    if (typeof value === "string") out[key] = truncate(value);
    else if (typeof value === "number") {
      if (!Number.isFinite(value)) continue;
      out[key] = value;
    } else if (typeof value === "boolean" || value === null) out[key] = value;
    else continue;
    count += 1;
  }
  return out;
}

export function sanitizeAttribution(input: unknown): Attribution | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const source = input as Record<string, unknown>;
  const out: Attribution = {};
  for (const key of [...UTM_KEYS, "ref", "referrer"] as const) {
    const value = source[key];
    if (typeof value === "string" && value.trim()) {
      out[key] = truncate(value.trim());
    }
  }
  return Object.keys(out).length ? out : null;
}

/** Public cellar URLs carry the owner's handle; analytics only keeps the route. */
export function normalizeTelemetryPath(pathname: string): string {
  const path = pathname.split(/[?#]/)[0] || "/";
  return truncate(path.replace(/^\/u\/[^/]+/, "/u/:handle"), 120);
}

/** External referrers keep only the host; paths can carry personal data. */
export function referrerHost(
  referrer: string | null | undefined,
  ownHost?: string
): string | null {
  if (!referrer) return null;
  try {
    const host = new URL(referrer).hostname;
    if (!host || host === ownHost) return null;
    return truncate(host);
  } catch {
    return null;
  }
}

// ── Browser ───────────────────────────────────────────────────────────────

const ANON_ID_KEY = "cavatale.anon_id";
const ATTRIBUTION_KEY = "cavatale.attr";
const DEDUPE_MS = 1000;
const recent = new Map<string, number>();

function telemetryDisabled(): boolean {
  if (typeof window === "undefined") return true;
  if (process.env.NODE_ENV === "development") return true;
  return navigator.doNotTrack === "1";
}

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function getAnonId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const existing = localStorage.getItem(ANON_ID_KEY);
    if (existing) return existing;
    const id = randomId();
    localStorage.setItem(ANON_ID_KEY, id);
    return id;
  } catch {
    return null;
  }
}

/** First-touch attribution for this browser session (UTMs, ref, referrer host). */
export function captureAttribution(): Attribution | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = sessionStorage.getItem(ATTRIBUTION_KEY);
    if (stored !== null) return sanitizeAttribution(JSON.parse(stored));
  } catch {
    /* fall through and recapture */
  }
  const params = new URLSearchParams(window.location.search);
  const raw: Record<string, string | null> = {
    ref: params.get("ref"),
    referrer: referrerHost(document.referrer, window.location.hostname),
  };
  for (const key of UTM_KEYS) raw[key] = params.get(key);
  const attribution = sanitizeAttribution(raw);
  try {
    sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(attribution ?? {}));
  } catch {
    /* private mode */
  }
  return attribution;
}

const OAUTH_INTENT_KEY = "cavatale.oauth_intent";
export type OAuthIntent = "login" | "signup";

/** Google sign-in finishes after a redirect; remember why we left. */
export function markOAuthIntent(intent: OAuthIntent): void {
  try {
    sessionStorage.setItem(OAUTH_INTENT_KEY, intent);
  } catch {
    /* private mode */
  }
}

export function consumeOAuthIntent(): OAuthIntent | null {
  try {
    const value = sessionStorage.getItem(OAUTH_INTENT_KEY);
    if (value === null) return null;
    sessionStorage.removeItem(OAUTH_INTENT_KEY);
    return value === "signup" ? "signup" : "login";
  } catch {
    return null;
  }
}

function send(body: string) {
  try {
    if (typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/events", blob)) return;
    }
  } catch {
    /* fall back to fetch */
  }
  void fetch("/api/events", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
    keepalive: true,
  }).catch(() => {});
}

export function track(event: TelemetryEvent, props?: TelemetryProps): void {
  if (telemetryDisabled() || !isTelemetryEvent(event)) return;
  const clean = sanitizeProps(props);
  const key = `${event}:${JSON.stringify(clean)}`;
  const now = Date.now();
  const last = recent.get(key);
  if (last !== undefined && now - last < DEDUPE_MS) return;
  recent.set(key, now);
  send(
    JSON.stringify({
      event,
      props: clean,
      path: normalizeTelemetryPath(window.location.pathname),
      anonId: getAnonId(),
      locale: document.documentElement.lang || null,
      utm: captureAttribution(),
    })
  );
}
