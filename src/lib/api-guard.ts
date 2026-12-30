import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Best-effort in-memory rate limit. On Vercel each isolate has its own Map,
 * so this is a soft guard — not a hard global quota.
 */
const WINDOW_MS = 10 * 60 * 1000;
/** Headroom for batch “Actualizar cava” (market refresh) across many SKUs. */
const MAX_REQUESTS = 120;
/** Stricter cap for founder-notify (abuse = spam to Discord/email). */
const NOTIFY_WINDOW_MS = 10 * 60 * 1000;
const NOTIFY_MAX_REQUESTS = 8;

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

function clientKey(request: Request, userId?: string | null): string {
  if (userId) return `user:${userId}`;
  return `ip:${clientIp(request)}`;
}

function hitRateLimit(
  key: string,
  maxRequests = MAX_REQUESTS,
  windowMs = WINDOW_MS
): boolean {
  const now = Date.now();
  const existing = buckets.get(key);
  if (!existing || existing.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return false;
  }
  existing.count += 1;
  if (existing.count > maxRequests) return true;
  return false;
}

export type ApiGuardOk = { ok: true; userId: string | null };
export type ApiGuardFail = { ok: false; response: NextResponse };
export type ApiGuardResult = ApiGuardOk | ApiGuardFail;

/**
 * Auth (when Supabase env is set) + soft rate limit for Kimi-backed routes.
 * Without Supabase config, allows the request (local demo) but still rate-limits by IP.
 */
const TRY_HEADER = "x-cavatale-try";
/**
 * Per visitor and day. Reading labels and telling stories count apart, so a
 * story that failed can be tried again without starting from the photo.
 */
const TRY_LIMITS = { scan: 2, story: 3 } as const;
export type TryStep = keyof typeof TRY_LIMITS;
/**
 * Per signed-in person and day: far above normal use, only there so one account
 * cannot run up the AI bill. "Actualizar cava" asks once per bottle, so stories
 * and other lookups leave room for a big cellar.
 */
const USER_LIMITS = { scan: 80, story: 200, other: 200 } as const;

export function tryIpHash(ip: string, salt = process.env.TRY_HASH_SALT || "cavatale"): string {
  return createHash("sha256").update(ip + salt).digest("hex").slice(0, 16);
}

export function tryDailyCap(raw = process.env.TRY_DAILY_CAP): number {
  const n = Number(raw || 300);
  return Number.isFinite(n) && n >= 1 ? Math.floor(n) : 300;
}

/** Null when the count itself failed. */
async function consumeTryQuota(
  supabase: Awaited<ReturnType<typeof createClient>>,
  hash: string,
  limit: number
): Promise<boolean | null> {
  const { data, error } = await supabase.rpc("consume_try_quota", {
    p_hash: hash,
    p_limit: limit,
  });
  if (error) {
    console.warn("[quota] check failed", error.message);
    return null;
  }
  return data === true;
}

export async function guardKimiApi(
  request: Request,
  opts?: { tryStep?: TryStep }
): Promise<ApiGuardResult> {
  let userId: string | null = null;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        const step = opts?.tryStep;
        if (!step || request.headers.get(TRY_HEADER) !== "1") {
          return {
            ok: false,
            response: NextResponse.json(
              { error: "Inicia sesión para usar esta función." },
              { status: 401 }
            ),
          };
        }
        const ipOk = await consumeTryQuota(
          supabase,
          `${tryIpHash(clientIp(request))}:${step}`,
          TRY_LIMITS[step]
        );
        const globalOk =
          ipOk &&
          (await consumeTryQuota(supabase, "__global__", tryDailyCap()));
        if (!ipOk || !globalOk) {
          return {
            ok: false,
            response: NextResponse.json(
              {
                error:
                  "Ya probaste Cavatale hoy. Crea tu cava gratis para seguir.",
              },
              { status: 429 }
            ),
          };
        }
      } else {
        userId = user.id;
        const kind = opts?.tryStep ?? "other";
        const left = await consumeTryQuota(
          supabase,
          `user:${tryIpHash(user.id)}:${kind}`,
          USER_LIMITS[kind]
        );
        // If the count fails, a signed-in person can still use their cellar.
        if (left === false) {
          return {
            ok: false,
            response: NextResponse.json(
              { error: "Llegaste al máximo de consultas de hoy. Vuelve mañana." },
              { status: 429 }
            ),
          };
        }
      }
    } catch {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "No se pudo verificar la sesión." },
          { status: 503 }
        ),
      };
    }
  }

  const key = clientKey(request, userId);
  if (hitRateLimit(key)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            "Demasiadas consultas seguidas. Espera unos minutos e inténtalo de nuevo.",
        },
        { status: 429 }
      ),
    };
  }

  return { ok: true, userId };
}

/**
 * Soft rate limit for /api/notify-signup (IP or user).
 * Call after auth/secret checks so attackers hit 401 before burning quota less often.
 */
export function guardNotifyRateLimit(request: Request, userId?: string | null): ApiGuardResult {
  const key = `notify:${clientKey(request, userId)}`;
  if (hitRateLimit(key, NOTIFY_MAX_REQUESTS, NOTIFY_WINDOW_MS)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Demasiados avisos. Espera unos minutos." },
        { status: 429 }
      ),
    };
  }
  return { ok: true, userId: userId ?? null };
}

/** First hop of x-forwarded-for, or x-real-ip. */
export function clientIp(request: Request): string {
  return (
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip") ||
    "unknown"
  );
}

/** Soft rate limit for /api/events: 60 per minute per IP. */
export function hitEventsRateLimit(request: Request): boolean {
  return hitRateLimit(`events:ip:${clientIp(request)}`, 60, 60 * 1000);
}

/** Soft rate limit for /api/share-card: 12 per minute per IP. */
export function hitShareCardRateLimit(request: Request): boolean {
  return hitRateLimit(`share-card:ip:${clientIp(request)}`, 12, 60 * 1000);
}

/** Constant-time-ish compare for optional SIGNUP_NOTIFY_SECRET. */
export function timingSafeEqualString(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let out = 0;
  for (let i = 0; i < a.length; i++) out |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return out === 0;
}
