import { createHash, randomBytes, timingSafeEqual } from "crypto";

/** Short-lived httpOnly cookie tying the Google return to this browser. */
export const GOOGLE_OAUTH_COOKIE = "cavatale_google_oauth";

export type GoogleOAuthPayload = {
  nonce: string;
  state: string;
  next: string;
};

export function googleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID?.trim() && process.env.GOOGLE_CLIENT_SECRET?.trim()
  );
}

/** Raw nonce for Supabase, hex SHA-256 for Google. Supabase hashes the raw value and compares. */
export function createNoncePair(): { nonce: string; hashedNonce: string } {
  const nonce = randomBytes(32).toString("base64url");
  const hashedNonce = createHash("sha256").update(nonce).digest("hex");
  return { nonce, hashedNonce };
}

export function createOAuthState(): string {
  return randomBytes(16).toString("base64url");
}

export function googleCallbackUrl(origin: string): string {
  return `${origin}/api/auth/google/callback`;
}

export function googleAuthorizeUrl(args: {
  origin: string;
  hashedNonce: string;
  state: string;
}): string {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim() ?? "";
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: googleCallbackUrl(args.origin),
    response_type: "code",
    scope: "openid email profile",
    nonce: args.hashedNonce,
    state: args.state,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export function parseOAuthCookie(raw: string | undefined): GoogleOAuthPayload | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoogleOAuthPayload>;
    if (
      typeof parsed.nonce !== "string" ||
      typeof parsed.state !== "string" ||
      typeof parsed.next !== "string" ||
      !parsed.nonce ||
      !parsed.state
    ) {
      return null;
    }
    return { nonce: parsed.nonce, state: parsed.state, next: parsed.next };
  } catch {
    return null;
  }
}

export function statesMatch(expected: string, received: string): boolean {
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  if (a.length !== b.length || a.length === 0) return false;
  return timingSafeEqual(a, b);
}

/** Exchange the Google code for an ID token. Returns null on any failure. */
export async function exchangeGoogleCode(args: {
  code: string;
  origin: string;
}): Promise<string | null> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) return null;

  const body = new URLSearchParams({
    code: args.code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: googleCallbackUrl(args.origin),
    grant_type: "authorization_code",
  });

  try {
    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { id_token?: unknown };
    return typeof json.id_token === "string" && json.id_token ? json.id_token : null;
  } catch {
    return null;
  }
}
