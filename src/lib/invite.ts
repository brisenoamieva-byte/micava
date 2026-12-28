/** Cookie holding a pending invite code through OAuth / email confirm. */
export const PENDING_INVITE_COOKIE = "micava_pending_invite";

export function normalizeInviteCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
}

/** Blank or punctuation-only means the optional invite was left empty. */
export function inviteCodeProvided(raw: string): boolean {
  return normalizeInviteCode(raw).length > 0;
}

export function pendingInviteCookieOptions(secure: boolean) {
  return {
    path: "/",
    maxAge: 60 * 60 * 24 * 7, // 7 days — covers email confirm delay
    sameSite: "lax" as const,
    secure,
    httpOnly: false, // readable by client after Google redirect setup
  };
}

export type InviteValidateResult =
  | { ok: true; remaining: number }
  | { ok: false; error: string };

export type InviteRedeemResult =
  | { ok: true; already?: boolean }
  | { ok: false; error: string };

export type MyInviteCode = {
  ok: true;
  code: string;
  maxUses: number;
  usesCount: number;
  remaining: number;
};

export function inviteErrorMessage(
  error: string | undefined,
  t: (key: string, params?: Record<string, string | number>) => string
): string {
  switch (error) {
    case "exhausted":
      return t("invite.errorExhausted");
    case "not_authenticated":
      return t("invite.errorAuth");
    case "not_invited":
      return t("invite.errorNotInvited");
    case "invalid":
    default:
      return t("invite.errorInvalid");
  }
}
