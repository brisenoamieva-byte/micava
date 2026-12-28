"use client";

import { type FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import {
  inviteErrorMessage,
  normalizeInviteCode,
  PENDING_INVITE_COOKIE,
} from "@/lib/invite";
import { useAuth } from "@/lib/auth-store";
import { useT } from "@/lib/i18n";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function InvitacionPage() {
  const t = useT();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!ready) return;
    if (!user) {
      router.replace("/registro");
    }
  }, [ready, user, router]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const normalized = normalizeInviteCode(code);
    if (normalized.length < 4) {
      setError(t("invite.errorInvalid"));
      return;
    }
    if (!isSupabaseConfigured()) {
      setError(t("auth.missingSupabase"));
      return;
    }
    setLoading(true);
    try {
      const supabase = createClient();
      const { data, error: err } = await supabase.rpc("redeem_invite_code", {
        p_code: normalized,
      });
      if (err) {
        setError(err.message);
        return;
      }
      const payload = data as { ok?: boolean; error?: string; already?: boolean };
      if (!payload?.ok) {
        setError(inviteErrorMessage(payload?.error, t));
        return;
      }
      document.cookie = `${PENDING_INVITE_COOKIE}=; path=/; max-age=0`;
      await supabase.rpc("ensure_my_invite_code");
      router.replace("/cava");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : t("invite.redeemFailed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="grain relative min-h-[100dvh]">
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 py-8 sm:px-6">
        <header className="flex items-center justify-between gap-3">
          <BrandMark size="md" />
          <LanguageSwitcher compact />
        </header>
        <section className="mt-10 flex flex-1 flex-col justify-center pb-16">
          <p className="micro-label text-[var(--wine)]">{t("invite.clubLabel")}</p>
          <h1 className="display mt-2 text-3xl text-ink">{t("invite.gateTitle")}</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">
            {t("invite.gateLead")}
          </p>
          <form onSubmit={onSubmit} className="mt-8 space-y-4">
            <label className="block">
              <span className="micro-label mb-1 block text-ink-soft">
                {t("invite.codeLabel")}
              </span>
              <input
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                required
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder={t("invite.codePlaceholder")}
                className="w-full min-h-[52px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2 text-center text-xl tracking-[0.18em] outline-none focus:border-[rgba(122,36,48,0.45)]"
              />
            </label>
            {error ? (
              <p className="text-sm text-[var(--wine)]" role="alert">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary min-h-[52px] w-full text-base"
            >
              {loading ? t("invite.redeeming") : t("invite.redeemCta")}
            </button>
          </form>
          <p className="mt-6 text-center text-sm text-ink-soft">
            <Link href="/cava" className="underline-offset-2 hover:underline">
              {t("invite.skipGate")}
            </Link>
          </p>
        </section>
      </div>
    </main>
  );
}
