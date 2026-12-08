import { NextResponse, type NextRequest } from "next/server";
import {
  GOOGLE_OAUTH_COOKIE,
  createNoncePair,
  createOAuthState,
  googleAuthorizeUrl,
  googleOAuthConfigured,
} from "@/lib/auth/google-direct";
import { safeNextPath } from "@/lib/auth/settle-session";

export async function GET(request: NextRequest) {
  const { origin, searchParams } = new URL(request.url);
  const next = safeNextPath(searchParams.get("next"));

  if (!googleOAuthConfigured()) {
    return NextResponse.redirect(`${origin}/login?error=auth`);
  }

  const { nonce, hashedNonce } = createNoncePair();
  const state = createOAuthState();
  const response = NextResponse.redirect(
    googleAuthorizeUrl({ origin, hashedNonce, state })
  );
  response.cookies.set(
    GOOGLE_OAUTH_COOKIE,
    JSON.stringify({ nonce, state, next }),
    {
      httpOnly: true,
      secure: origin.startsWith("https"),
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 10,
    }
  );
  return response;
}
