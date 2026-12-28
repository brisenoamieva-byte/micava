import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { clientIp, hitEventsRateLimit } from "@/lib/api-guard";
import { createClient } from "@/lib/supabase/server";
import {
  isTelemetryEvent,
  normalizeTelemetryPath,
  sanitizeAttribution,
  sanitizeProps,
  truncate,
} from "@/lib/telemetry";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 4 * 1024;

type EventBody = {
  event?: unknown;
  props?: unknown;
  path?: unknown;
  anonId?: unknown;
  locale?: unknown;
  utm?: unknown;
};

function shortString(value: unknown, max = 80): string | null {
  return typeof value === "string" && value.trim()
    ? truncate(value.trim(), max)
    : null;
}

function hashIp(ip: string): string {
  const salt = process.env.TELEMETRY_SALT || "cavatale";
  return createHash("sha256").update(ip + salt).digest("hex").slice(0, 16);
}

function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export async function POST(request: Request) {
  const raw = await request.text();
  if (Buffer.byteLength(raw, "utf8") > MAX_BODY_BYTES) {
    return NextResponse.json({ error: "too_large" }, { status: 400 });
  }

  let body: EventBody;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "invalid" }, { status: 400 });
    }
    body = parsed as EventBody;
  } catch {
    return NextResponse.json({ error: "invalid" }, { status: 400 });
  }

  if (!isTelemetryEvent(body.event)) {
    return NextResponse.json({ error: "unknown_event" }, { status: 400 });
  }

  if (hitEventsRateLimit(request)) {
    return NextResponse.json({ error: "rate_limited" }, { status: 429 });
  }

  const path = shortString(body.path, 200);
  const utm = sanitizeAttribution(body.utm);
  const row = {
    event: body.event,
    anon_id: shortString(body.anonId, 64),
    path: path ? normalizeTelemetryPath(path) : null,
    referrer: utm?.referrer ?? null,
    utm,
    props: sanitizeProps(body.props),
    locale: shortString(body.locale, 8),
    ip_hash: hashIp(clientIp(request)),
  };

  if (!isSupabaseConfigured()) {
    console.log(JSON.stringify({ type: "event", ...row }));
    return new NextResponse(null, { status: 204 });
  }

  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const sub = data?.claims?.sub;
    const { error } = await supabase
      .from("product_events")
      .insert({ ...row, user_id: typeof sub === "string" ? sub : null });
    if (error) console.warn("[events] insert failed", error.message);
  } catch (err) {
    console.warn(
      "[events] insert failed",
      err instanceof Error ? err.message : err
    );
  }
  return new NextResponse(null, { status: 204 });
}
