import { NextResponse, type NextRequest } from "next/server";
import { createAuthRouteClient } from "@/lib/supabase/auth-route";
import {
  GOOGLE_OAUTH_COOKIE,
  exchangeGoogleCode,
  parseOAuthCookie,
  statesMatch,
} from "@/lib/auth/google-direct";
import {
  notifyIfNewSignup,
  pathAfterSession,
  safeNextPath,
} from "@/lib/auth/settle-session";
import { PENDING_INVITE_COOKIE } from "@/lib/invite";

function clearOAuthCookie(response: NextResponse, secure: boolean) {
  response.cookies.set(GOOGLE_OAUTH_COOKIE, "", {
    httpOnly: true,
    secure,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const secure = origin.startsWith("https");
  const fail = NextResponse.redirect(`${origin}/login?error=auth`);
  clearOAuthCookie(fail, secure);

  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const payload = parseOAuthCookie(
    request.cookies.get(GOOGLE_OAUTH_COOKIE)?.value
  );

  if (
    searchParams.get("error") ||
    !code ||
    !state ||
    !payload ||
    !statesMatch(payload.state, state)
  ) {
    return fail;
  }

  const idToken = await exchangeGoogleCode({ code, origin });
  if (!idToken) return fail;

  const next = safeNextPath(payload.next);
  const response = NextResponse.redirect(`${origin}${next}`);
  clearOAuthCookie(response, secure);
  const supabase = createAuthRouteClient(request, response);
  const { error } = await supabase.auth.signInWithIdToken({
    provider: "google",
    token: idToken,
    nonce: payload.nonce,
  });
  if (error) return fail;

  await notifyIfNewSignup(supabase);
  const path = await pathAfterSession(supabase, request, next);
  response.headers.set("Location", `${origin}${path}`);
  response.cookies.set(PENDING_INVITE_COOKIE, "", { path: "/", maxAge: 0 });
  return response;
}
