import { NextResponse, type NextRequest } from "next/server";
import { timingSafeEqualString } from "@/lib/api-guard";
import { parseLocale } from "@/lib/locale-pref";
import { PUSH_FOCUS_URL } from "@/lib/push-payload";
import { sendPushToUser } from "@/lib/push-send";
import { getDictionary, translate } from "@/lib/i18n/translate";
import { createServiceClient } from "@/lib/supabase/service";

export const runtime = "nodejs";

/** Sends one test notification. Protected by PUSH_TEST_SECRET. */
export async function POST(request: NextRequest) {
  const secret = process.env.PUSH_TEST_SECRET?.trim() ?? "";
  const given = request.headers.get("x-push-secret") ?? "";
  if (!secret || !timingSafeEqualString(given, secret)) {
    return NextResponse.json({ error: "No autorizado." }, { status: 401 });
  }

  const admin = createServiceClient();
  if (!admin) {
    return NextResponse.json({ error: "Falta la clave de servicio." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { userId?: unknown } | null;
  const userId = typeof body?.userId === "string" ? body.userId.trim() : "";
  if (!userId) {
    return NextResponse.json({ error: "Falta userId." }, { status: 400 });
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("locale")
    .eq("id", userId)
    .maybeSingle();
  const locale = parseLocale(profile?.locale) ?? "en";
  const t = (key: string) => translate(getDictionary(locale), key);

  const result = await sendPushToUser(admin, userId, {
    title: t("notify.peakTitle"),
    body: t("notify.testBody"),
    url: PUSH_FOCUS_URL,
  });
  return NextResponse.json(result);
}
