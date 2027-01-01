import { NextResponse, type NextRequest } from "next/server";
import { sessionClient, sessionUser } from "@/lib/api-session";
import { parseLocale } from "@/lib/locale-pref";

export const runtime = "nodejs";

/** Stores the UI language so push copy can match it. */
export async function POST(request: NextRequest) {
  const user = await sessionUser(request);
  if (!user) {
    return NextResponse.json({ error: "Inicia sesión." }, { status: 401 });
  }
  const supabase = sessionClient(request);
  if (!supabase) {
    return NextResponse.json({ error: "Supabase no está configurado." }, { status: 503 });
  }

  const body = (await request.json().catch(() => null)) as { locale?: unknown } | null;
  const locale = parseLocale(body?.locale);
  if (!locale) {
    return NextResponse.json({ error: "Idioma no válido." }, { status: 400 });
  }

  const { error } = await supabase.from("profiles").update({ locale }).eq("id", user.id);
  if (error) {
    return NextResponse.json({ error: "No se pudo guardar el idioma." }, { status: 500 });
  }
  await supabase
    .from("push_subscriptions")
    .update({ locale })
    .eq("user_id", user.id);

  return NextResponse.json({ ok: true });
}
