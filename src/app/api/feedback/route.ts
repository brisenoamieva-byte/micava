import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { guardNotifyRateLimit } from "@/lib/api-guard";
import { notifyFounder } from "@/lib/notify-signup";

export const runtime = "nodejs";

const MAX_LEN = 1500;

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    return NextResponse.json({ ok: false }, { status: 503 });
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll() {
        /* read-only */
      },
    },
  });
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user?.email) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  const limited = guardNotifyRateLimit(request, user.id);
  if (!limited.ok) return limited.response;

  let message = "";
  try {
    const body = (await request.json()) as { message?: string };
    message = typeof body.message === "string" ? body.message : "";
  } catch {
    message = "";
  }
  message = message.replace(/\u0000/g, "").trim().slice(0, MAX_LEN);
  if (message.length < 2) {
    return NextResponse.json({ ok: false, error: "empty" }, { status: 400 });
  }

  const meta = user.user_metadata ?? {};
  const name =
    (typeof meta.display_name === "string" && meta.display_name.trim()) ||
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "Sin nombre";

  const text = [
    "Mensaje para Cavatale",
    `De: ${name}`,
    `Email: ${user.email}`,
    "",
    message,
  ].join("\n");

  const result = await notifyFounder({
    subject: `Cavatale · ${name}`,
    text,
    replyTo: user.email,
  });

  if (!result.sent) {
    return NextResponse.json({ ok: false }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
