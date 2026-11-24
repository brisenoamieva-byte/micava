import { NextResponse, type NextRequest } from "next/server";
import { createAuthRouteClient } from "@/lib/supabase/auth-route";
import {
  PENDING_PASSWORD_COOKIE,
  pendingPasswordCookieOptions,
} from "@/lib/pending-password";
import {
  isRecentlyCreatedUser,
  notifyNewSignup,
} from "@/lib/notify-signup";
import {
  normalizeInviteCode,
  PENDING_INVITE_COOKIE,
} from "@/lib/invite";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const type = searchParams.get("type");
  const nextRaw = searchParams.get("next") ?? "/cava";
  const isRecovery = type === "recovery";
  const next = isRecovery
    ? "/nueva-contrasena"
    : nextRaw.startsWith("/") && !nextRaw.startsWith("//")
      ? nextRaw
      : "/cava";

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

  async function maybeNotifyNewUser(
    supabase: ReturnType<typeof createAuthRouteClient>
  ) {
    if (isRecovery) return;
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email || !isRecentlyCreatedUser(user.created_at)) return;
      const meta = user.user_metadata ?? {};
      await notifyNewSignup({
        email: user.email,
        displayName:
          (meta.display_name as string | undefined) ||
          (meta.full_name as string | undefined) ||
          (meta.name as string | undefined) ||
          null,
        provider:
          typeof user.app_metadata?.provider === "string"
            ? user.app_metadata.provider
            : "oauth",
        userId: user.id,
      });
    } catch {
      /* never block auth redirect */
    }
  }

  async function resolveInvitePath(
    supabase: ReturnType<typeof createAuthRouteClient>
  ): Promise<string> {
    if (isRecovery) return next;
    try {
      const raw = request.cookies.get(PENDING_INVITE_COOKIE)?.value || "";
      const pending = normalizeInviteCode(decodeURIComponent(raw));
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return next;

      const { data: status } = await supabase.rpc("my_invite_status");
      const invited = Boolean(
        status &&
          typeof status === "object" &&
          (status as { invited?: boolean }).invited
      );

      if (invited) {
        await supabase.rpc("ensure_my_invite_code");
        return next;
      }

      if (pending.length >= 4) {
        const { data: redeemed } = await supabase.rpc("redeem_invite_code", {
          p_code: pending,
        });
        const ok =
          redeemed &&
          typeof redeemed === "object" &&
          (redeemed as { ok?: boolean }).ok;
        if (ok) {
          await supabase.rpc("ensure_my_invite_code");
          return next;
        }
        return "/invitacion";
      }

      if (isRecentlyCreatedUser(user.created_at)) {
        return "/invitacion";
      }
      return next;
    } catch {
      return next;
    }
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
      await maybeNotifyNewUser(supabase);
      const path = await resolveInvitePath(supabase);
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
      await maybeNotifyNewUser(supabase);
      if (type === "recovery") return response;
      const path = await resolveInvitePath(supabase);
      return finish(response, path);
    }
  }

  return NextResponse.redirect(fail);
}
