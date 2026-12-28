import type { NextRequest } from "next/server";
import type { createAuthRouteClient } from "@/lib/supabase/auth-route";
import {
  isRecentlyCreatedUser,
  notifyNewSignup,
} from "@/lib/notify-signup";
import { normalizeInviteCode, PENDING_INVITE_COOKIE } from "@/lib/invite";

type AuthClient = ReturnType<typeof createAuthRouteClient>;

export function safeNextPath(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/cava";
  return raw;
}

/** Founder mail for a brand-new account. Never throws. */
export async function notifyIfNewSignup(supabase: AuthClient): Promise<void> {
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

/**
 * After sign-in, redeem a pending invite when there is one and make sure the
 * member has a personal code. The club is open, so this never blocks `next`.
 */
export async function pathAfterSession(
  supabase: AuthClient,
  request: NextRequest,
  next: string
): Promise<string> {
  try {
    const raw = request.cookies.get(PENDING_INVITE_COOKIE)?.value || "";
    const pending = normalizeInviteCode(decodeURIComponent(raw));
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return next;

    if (pending.length >= 4) {
      await supabase.rpc("redeem_invite_code", { p_code: pending });
    }
    await supabase.rpc("ensure_my_invite_code");
    return next;
  } catch {
    return next;
  }
}
