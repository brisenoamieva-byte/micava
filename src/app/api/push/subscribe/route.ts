import { NextResponse, type NextRequest } from "next/server";
import { sessionClient, sessionUser } from "@/lib/api-session";
import { parseLocale } from "@/lib/locale-pref";
import { drinkStatus } from "@/lib/drink-window";
import { wineIdentityKey } from "@/lib/analytics";
import { wineFromRow, type WineRow } from "@/lib/supabase/map";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";

type Body = {
  endpoint?: unknown;
  keys?: { p256dh?: unknown; auth?: unknown };
  locale?: unknown;
};

function text(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > max) return null;
  return trimmed;
}

/** Saves or refreshes this browser's push subscription. */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  }
  const supabase = sessionClient(request);
  if (!supabase) {
    return NextResponse.json({ error: "Supabase no está configurado." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as Body | null;
  const endpoint = text(body?.endpoint, 2000);
  const p256dh = text(body?.keys?.p256dh, 200);
  const auth = text(body?.keys?.auth, 200);
  const locale = parseLocale(body?.locale) ?? "en";
  if (!endpoint || !endpoint.startsWith("https://") || !p256dh || !auth) {
    return NextResponse.json({ error: "Suscripción incompleta." }, { status: 400 });
  }

  const admin = createServiceClient();
  const writer = admin ?? supabase;
  const { error } = await writer.from("push_subscriptions").upsert(
    {
      user_id: user.id,
      endpoint,
      p256dh,
      auth,
      locale,
      last_seen_at: new Date().toISOString(),
    },
    { onConflict: "endpoint" }
  );
  if (error) {
    return NextResponse.json({ error: "No se pudo guardar el aviso." }, { status: 500 });
  }

  // First subscription: remember current peaks so enabling does not notify them all.
  if (admin) {
    const { data: existing } = await admin
      .from("push_alert_state")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!existing) {
      const { data: rows } = await admin.from("wines").select("*").eq("user_id", user.id);
      const peakIds = ((rows ?? []) as WineRow[])
        .map((row) => wineFromRow(row))
        .filter((wine) => drinkStatus(wine) === "peak")
        .map((wine) => wineIdentityKey(wine));
      await admin.from("push_alert_state").upsert({
        user_id: user.id,
        peak_ids: peakIds,
        updated_at: new Date().toISOString(),
      });
    }
    await admin.from("profiles").update({ locale }).eq("id", user.id);
  }

  return NextResponse.json({ ok: true });
}

/** Removes this browser's subscription. */
export async function DELETE(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  }
  const supabase = sessionClient(request);
  if (!supabase) {
    return NextResponse.json({ error: "Supabase no está configurado." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  const endpoint = text(body?.endpoint, 2000);
  if (!endpoint) {
    return NextResponse.json({ error: "Falta el endpoint." }, { status: 400 });
  }

  const { error } = await supabase
    .from("push_subscriptions")
    .delete()
    .eq("user_id", user.id)
    .eq("endpoint", endpoint);
  if (error) {
    return NextResponse.json({ error: "No se pudo quitar el aviso." }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
