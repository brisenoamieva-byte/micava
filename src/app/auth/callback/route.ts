import { NextResponse, type NextRequest } from "next/server";
import { createAuthRouteClient } from "@/lib/supabase/auth-route";
import {
  PENDING_PASSWORD_COOKIE,
  pendingPasswordCookieOptions,
} from "@/lib/pending-password";
import { PENDING_INVITE_COOKIE } from "@/lib/invite";
import {
  notifyIfNewSignup,
  pathAfterSession,
  safeNextPath,
} from "@/lib/auth/settle-session";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const isRecovery = type === "recovery";
  const next = isRecovery
    ? "/nueva-contrasena"
    : safeNextPath(searchParams.get("next"));

  const fail = `${origin}/login?error=auth`;
  const secure = origin.startsWith("https");

  function buildRedirect(path: string) {
    const response = NextResponse.redirect(`${origin}${path}`);
    if (isRecovery) {
      response.cookies.set(
        PENDING_PASSWORD_COOKIE,
        "1",
        pendingPasswordCookieOptions(secure)
      );
    }
    return response;
  }

  function finish(response: NextResponse, path: string) {
    response.headers.set("Location", `${origin}${path}`);
    response.cookies.set(PENDING_INVITE_COOKIE, "", { path: "/", maxAge: 0 });
    return response;
  }

  if (code) {
    const response = buildRedirect(next);
    const supabase = createAuthRouteClient(request, response);
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      if (!isRecovery) await notifyIfNewSignup(supabase);
      const path = isRecovery ? next : await pathAfterSession(supabase, request, next);
      return finish(response, path);
    }
  }

  const tokenHash = searchParams.get("token_hash");
  if (tokenHash && (type === "recovery" || type === "email")) {
    const response = buildRedirect(
      type === "recovery" ? "/nueva-contrasena" : next
    );
    const supabase = createAuthRouteClient(request, response);
    const { error } = await supabase.auth.verifyOtp({
      type: type === "recovery" ? "recovery" : "email",
      token_hash: tokenHash,
    });
    if (!error) {
      if (type !== "recovery") await notifyIfNewSignup(supabase);
      if (type === "recovery") return response;
      const path = await pathAfterSession(supabase, request, next);
      return finish(response, path);
    }
  }

  return NextResponse.redirect(fail);
}
