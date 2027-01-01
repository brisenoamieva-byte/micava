import { NextResponse } from "next/server";
import { timingSafeEqualString } from "@/lib/api-guard";
import { parseLocale } from "@/lib/locale-pref";
import {
  emptyPushAlertState,
  planDrinkPush,
  type PushAlertState,
} from "@/lib/push-alerts";
import { sendPushToUser } from "@/lib/push-send";
import { wineFromRow, type WineRow } from "@/lib/supabase/map";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RUN_LIMIT = 200;

type StateRow = {
  user_id: string;
  peak_ids: unknown;
  last_peak_at: string | null;
  last_ready_at: string | null;
};

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim() ?? "";
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  return Boolean(secret) && timingSafeEqualString(token, secret);
}

function stateFromRow(row: StateRow | undefined): PushAlertState {
  if (!row) return emptyPushAlertState();
  const peakIds = Array.isArray(row.peak_ids)
    ? row.peak_ids.filter((id): id is string => typeof id === "string")
    : [];
  return {
    peakIds,
    lastPeakAt: parseTime(row.last_peak_at),
    lastReadyAt: parseTime(row.last_ready_at),
    seeded: true,
  };
}

function parseTime(value: string | null): number | null {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function iso(ms: number | null): string | null {
  return ms == null || !Number.isFinite(ms) ? null : new Date(ms).toISOString();
}

/** Daily push for bottles that entered peak, or a ready-window reminder. */
export async function GET(request: Request) {
  if (!authorized(request)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const admin = createServiceClient();
  if (!admin) {
    return NextResponse.json({ error: "Falta la clave de servicio." }, { status: 503 });
  }

  const { data: subs, error } = await admin
    .from("push_subscriptions")
    .select("user_id, locale")
    .order("user_id")
    .limit(1000);
  if (error) {
    return NextResponse.json({ error: "No se pudieron leer las suscripciones." }, { status: 500 });
  }

  const users = new Map<string, string>();
  for (const row of subs ?? []) {
    if (!users.has(row.user_id)) users.set(row.user_id, row.locale);
  }

  let sent = 0;
  let skipped = 0;
  let failed = 0;
  let seen = 0;

  for (const [userId, subLocale] of users) {
    if (seen >= RUN_LIMIT) {
      skipped += 1;
      continue;
    }
    seen += 1;

    try {
      const [{ data: profile }, { data: wines }, { data: stateRow }] = await Promise.all([
        admin.from("profiles").select("locale").eq("id", userId).maybeSingle(),
        admin.from("wines").select("*").eq("user_id", userId),
        admin.from("push_alert_state").select("*").eq("user_id", userId).maybeSingle(),
      ]);

      const locale =
        parseLocale(profile?.locale) ?? parseLocale(subLocale) ?? "en";
      const plan = planDrinkPush({
        wines: ((wines ?? []) as WineRow[]).map((row) => wineFromRow(row)),
        state: stateFromRow(stateRow as StateRow | undefined),
        locale,
      });

      if (plan.action === "send") {
        const result = await sendPushToUser(admin, userId, plan.payload);
        if (result.sent === 0) {
          failed += 1;
          continue;
        }
        sent += 1;
      } else {
        skipped += 1;
      }

      await admin.from("push_alert_state").upsert({
        user_id: userId,
        peak_ids: plan.next.peakIds,
        last_peak_at: iso(plan.next.lastPeakAt),
        last_ready_at: iso(plan.next.lastReadyAt),
        updated_at: new Date().toISOString(),
      });
    } catch {
      failed += 1;
    }
  }

  console.info("[drink-alerts]", { sent, skipped, failed });
  return NextResponse.json({ sent, skipped, failed });
}
