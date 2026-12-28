"use client";

import { useEffect, useState } from "react";
import { useLocale, useT } from "@/lib/i18n";
import {
  inviteErrorMessage,
  type MyInviteCode,
} from "@/lib/invite";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { isFounderEmail } from "@/lib/founder";
import {
  buildInviteFriendText,
  openWhatsAppWithText,
} from "@/lib/share-wine";
import { track } from "@/lib/telemetry";

type FounderPulse = {
  ok: true;
  codes: {
    code: string;
    maxUses: number;
    usesCount: number;
    remaining: number;
  }[];
  members: {
    name: string | null;
    email: string | null;
    created_at: string;
    invited_at: string | null;
  }[];
};

type Props = {
  open: boolean;
  onClose: () => void;
};

export function InviteClubCard({ open, onClose }: Props) {
  if (!open) return null;
  return <InviteClubSheet onClose={onClose} />;
}

/** Mounted on open, so each opening loads the code fresh. */
function InviteClubSheet({ onClose }: Pick<Props, "onClose">) {
  const t = useT();
  const { locale } = useLocale();
  const [invite, setInvite] = useState<MyInviteCode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(() => isSupabaseConfigured());
  const [founderPulse, setFounderPulse] = useState<FounderPulse | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured()) return;
    let cancelled = false;
    void (async () => {
      try {
        const supabase = createClient();
        const { data, error: err } = await supabase.rpc("ensure_my_invite_code");
        if (cancelled) return;
        if (err) {
          setError(err.message);
          setInvite(null);
          return;
        }
        const payload = data as MyInviteCode | { ok: false; error?: string };
        if (!payload || payload.ok !== true) {
          setError(
            inviteErrorMessage(
              payload && "error" in payload ? payload.error : "invalid",
              t
            )
          );
          setInvite(null);
          return;
        }
        setInvite(payload);

        const {
          data: { user },
        } = await supabase.auth.getUser();
        if (!isFounderEmail(user?.email)) {
          setFounderPulse(null);
          return;
        }
        const pulse = await supabase.rpc("founder_club_pulse");
        if (cancelled) return;
        const body = pulse.data as FounderPulse | { ok?: boolean } | null;
        if (!pulse.error && body && body.ok === true) {
          setFounderPulse(body as FounderPulse);
        } else {
          const masters = await Promise.all(
            ["CAVATALE", "AMIEVA"].map(async (code) => {
              const { data } = await supabase.rpc("validate_invite_code", {
                p_code: code,
              });
              const row = data as { ok?: boolean; remaining?: number } | null;
              return {
                code,
                maxUses: code === "CAVATALE" ? 500 : 100,
                usesCount:
                  row?.ok && typeof row.remaining === "number"
                    ? (code === "CAVATALE" ? 500 : 100) - row.remaining
                    : 0,
                remaining:
                  row?.ok && typeof row.remaining === "number"
                    ? row.remaining
                    : 0,
              };
            })
          );
          setFounderPulse({ ok: true, codes: masters, members: [] });
        }
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : t("invite.loadFailed"));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [t]);

  async function copyCode() {
    if (!invite?.code) return;
    try {
      await navigator.clipboard.writeText(invite.code);
      track("invite_link_copied", { channel: "copy" });
      setHint(t("invite.codeCopied"));
      window.setTimeout(() => setHint(null), 2500);
    } catch {
      setHint(null);
    }
  }

  function shareWhatsApp() {
    if (!invite?.code) return;
    // Copy code first so it's ready if they need it elsewhere.
    void navigator.clipboard.writeText(invite.code).catch(() => {});
    openWhatsAppWithText(buildInviteFriendText(invite.code, locale));
    track("invite_link_copied", { channel: "whatsapp" });
    setHint(t("invite.whatsappOpened"));
    window.setTimeout(() => setHint(null), 3000);
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(20,18,16,0.45)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="invite-club-title"
      onClick={onClose}
    >
      <div
        className="panel max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[18px] p-4 sm:rounded-[14px] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <p className="micro-label text-[var(--wine)]">{t("invite.clubLabel")}</p>
            <h2 id="invite-club-title" className="display mt-1 text-2xl text-ink">
              {t("invite.clubTitle")}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-ink-soft">
              {t("invite.clubLead")}
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost min-h-[44px] px-3 text-sm"
            onClick={onClose}
          >
            {t("common.close")}
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-ink-soft">{t("common.loading")}</p>
        ) : null}
        {error ? (
          <p className="text-sm text-[var(--wine)]" role="alert">
            {error}
          </p>
        ) : null}

        {invite ? (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => void copyCode()}
              className="w-full rounded-[12px] border border-[rgba(110,31,44,0.22)] bg-[rgba(110,31,44,0.06)] px-4 py-5 text-center transition hover:bg-[rgba(110,31,44,0.1)] active:scale-[0.99]"
              aria-label={t("invite.tapToCopy")}
            >
              <p className="micro-label text-ink-soft">{t("invite.yourCode")}</p>
              <p className="display mt-2 text-4xl tracking-[0.14em] text-ink">
                {invite.code}
              </p>
              <p className="mt-3 text-base font-medium text-[var(--wine)]">
                {hint === t("invite.codeCopied")
                  ? t("invite.codeCopied")
                  : t("invite.tapToCopy")}
              </p>
              <p className="mt-2 text-sm text-ink-soft">
                {t("invite.remaining", { count: invite.remaining })}
              </p>
            </button>

            <button
              type="button"
              className="btn btn-primary min-h-[56px] w-full text-base"
              onClick={shareWhatsApp}
            >
              {t("invite.shareWhatsapp")}
            </button>

            {hint && hint !== t("invite.codeCopied") ? (
              <p className="text-center text-sm text-ink-soft" role="status">
                {hint}
              </p>
            ) : null}

            <p className="text-center text-sm leading-relaxed text-ink-soft">
              {t("invite.whatsappHint")}
            </p>
          </div>
        ) : null}

        {founderPulse ? (
          <div className="mt-6 space-y-3 border-t border-[var(--line)] pt-4">
            <p className="micro-label text-[var(--wine)]">
              {t("invite.founderPulse")}
            </p>
            {founderPulse.codes.length > 0 ? (
              <ul className="space-y-1.5 text-sm text-ink">
                {founderPulse.codes.map((c) => (
                  <li
                    key={c.code}
                    className="flex items-baseline justify-between gap-3"
                  >
                    <span className="font-medium tracking-[0.08em]">{c.code}</span>
                    <span className="text-ink-soft">
                      {t("invite.founderSeats", {
                        used: c.usesCount,
                        remaining: c.remaining,
                      })}
                    </span>
                  </li>
                ))}
              </ul>
            ) : null}
            {founderPulse.members.length > 0 ? (
              <ul className="space-y-2 text-sm">
                {founderPulse.members.map((m) => (
                  <li key={`${m.email ?? m.name}-${m.created_at}`}>
                    <p className="font-medium text-ink">
                      {m.name?.trim() || "Sin nombre"}
                    </p>
                    <p className="text-ink-soft">{m.email}</p>
                    <p className="text-xs text-ink-soft">
                      {new Date(m.created_at).toLocaleString()}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-ink-soft">{t("invite.founderEmpty")}</p>
            )}
          </div>
        ) : null}
      </div>
    </div>
  );
}
