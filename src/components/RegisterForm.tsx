"use client";

import { type FormEvent, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { PasswordInput } from "@/components/PasswordInput";
import { AuthDivider, GoogleAuthButton } from "@/components/GoogleAuthButton";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import {
  inviteCodeProvided,
  inviteErrorMessage,
  normalizeInviteCode,
  PENDING_INVITE_COOKIE,
} from "@/lib/invite";
import { useT } from "@/lib/i18n";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { track } from "@/lib/telemetry";
import { useLocationSearch } from "@/lib/use-browser-state";

function storePendingInvite(code: string) {
  const secure = window.location.protocol === "https:";
  document.cookie = `${PENDING_INVITE_COOKIE}=${encodeURIComponent(code)}; path=/; max-age=${60 * 60 * 24 * 7}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

function inviteFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  const raw =
    params.get("codigo") ||
    params.get("code") ||
    params.get("invite") ||
    "";
  return normalizeInviteCode(raw);
}

export function RegisterForm() {
  const t = useT();
  const router = useRouter();
  const [displayName, setDisplayName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [codeFromLink, setCodeFromLink] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [bottlePledge, setBottlePledge] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const codeInputRef = useRef<HTMLInputElement>(null);
  const signupStartedRef = useRef(false);

  function trackSignupStarted(method: "email" | "google") {
    if (signupStartedRef.current) return;
    signupStartedRef.current = true;
    track("signup_started", { method });
  }

  const search = useLocationSearch();
  const linkCode = inviteFromSearch(search);
  const [appliedLinkCode, setAppliedLinkCode] = useState("");
  if (linkCode && linkCode !== appliedLinkCode) {
    setAppliedLinkCode(linkCode);
    setInviteCode(linkCode);
    setCodeFromLink(true);
  }

  useEffect(() => {
    if (linkCode) storePendingInvite(linkCode);
  }, [linkCode]);

  async function copyInviteCode() {
    const value = normalizeInviteCode(inviteCode);
    if (!value) return;
    let ok = false;
    try {
      await navigator.clipboard.writeText(value);
      ok = true;
    } catch {
      const el = codeInputRef.current;
      if (el) {
        el.focus();
        el.select();
        try {
          ok = document.execCommand("copy");
        } catch {
          ok = false;
        }
      }
    }
    if (!ok) return;
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  }

  if (!isSupabaseConfigured()) {
    return (
      <p className="text-sm text-ink-soft">{t("auth.missingSupabase")}</p>
    );
  }

  /** Empty is allowed. A typed code must be valid or signup stops. */
  async function validateOptionalInvite(raw: string): Promise<string | null> {
    if (!inviteCodeProvided(raw)) return "";
    const normalized = normalizeInviteCode(raw);
    if (normalized.length < 4) {
      setError(t("invite.errorInvalid"));
      return null;
    }
    const supabase = createClient();
    const { data, error: err } = await supabase.rpc("validate_invite_code", {
      p_code: normalized,
    });
    if (err) {
      setError(err.message);
      return null;
    }
    const payload = data as { ok?: boolean; error?: string };
    if (!payload?.ok) {
      setError(inviteErrorMessage(payload?.error, t));
      return null;
    }
    return normalized;
  }

  async function redeemAndEnsure(code: string) {
    const supabase = createClient();
    if (code) {
      try {
        await supabase.rpc("redeem_invite_code", { p_code: code });
      } catch {
        /* optional code — account creation already succeeded */
      }
    }
    try {
      await supabase.rpc("ensure_my_invite_code");
    } catch {
      /* personal code can be minted later from the cellar */
    }
    document.cookie = `${PENDING_INVITE_COOKIE}=; path=/; max-age=0`;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setLoading(true);
    trackSignupStarted("email");
    try {
      const normalized = await validateOptionalInvite(inviteCode);
      if (normalized === null) return;

      if (normalized) storePendingInvite(normalized);
      const supabase = createClient();
      const { data, error: err } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: displayName.trim() || undefined,
            bottle_pledge: bottlePledge,
            ...(normalized ? { invite_code: normalized } : {}),
          },
          emailRedirectTo:
            typeof window !== "undefined"
              ? `${window.location.origin}/auth/callback?next=/cava`
              : undefined,
        },
      });
      if (err) {
        setError(err.message);
        return;
      }
      if (data.session) {
        await redeemAndEnsure(normalized);
        void fetch("/api/notify-signup", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            displayName: displayName.trim() || null,
            provider: "email",
          }),
        }).catch(() => {});
        router.replace("/cava");
        router.refresh();
        track("signup_completed", { method: "email", pending: false });
        return;
      }
      track("signup_completed", { method: "email", pending: true });
      setInfo(t("auth.confirmEmail"));
    } catch (err) {
      setError(err instanceof Error ? err.message : t("auth.registerFailed"));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <LanguageSwitcher compact />
      </div>
      <p className="rounded-[10px] border border-[rgba(110,31,44,0.18)] bg-[rgba(110,31,44,0.05)] px-3 py-2.5 text-sm leading-relaxed text-ink-soft">
        {codeFromLink ? t("invite.registerHintPrefill") : t("invite.registerHint")}
      </p>
      <form onSubmit={onSubmit} className="space-y-4">
        <div className="block">
          <label
            htmlFor="invite-code"
            className="micro-label mb-1 block text-ink-soft"
          >
            {t("invite.codeLabel")}
          </label>
          <div className="flex items-stretch gap-2">
            <input
              id="invite-code"
              ref={codeInputRef}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              value={inviteCode}
              onChange={(e) => {
                setCodeFromLink(false);
                setInviteCode(e.target.value.toUpperCase());
              }}
              placeholder={t("invite.codePlaceholder")}
              className="min-w-0 flex-1 min-h-[52px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2 text-center text-xl tracking-[0.18em] outline-none focus:border-[rgba(122,36,48,0.45)]"
            />
            <button
              type="button"
              className="btn btn-ghost min-h-[52px] shrink-0 px-3 text-sm"
              disabled={!inviteCode.trim()}
              onClick={() => void copyInviteCode()}
            >
              {copied ? t("common.copied") : t("common.copy")}
            </button>
          </div>
        </div>
        <label className="block">
          <span className="micro-label mb-1 block text-ink-soft">
            {t("auth.displayName")}
          </span>
          <input
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder={t("auth.displayNamePlaceholder")}
            className="w-full min-h-[48px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2 outline-none focus:border-[rgba(122,36,48,0.45)]"
          />
        </label>
        <label className="block">
          <span className="micro-label mb-1 block text-ink-soft">
            {t("auth.email")}
          </span>
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full min-h-[48px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2 outline-none focus:border-[rgba(122,36,48,0.45)]"
          />
        </label>
        <PasswordInput
          label={t("auth.password")}
          required
          autoComplete="new-password"
          minLength={6}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />

        <label className="flex items-start gap-2 text-sm text-ink">
          <input
            type="checkbox"
            className="mt-1"
            checked={bottlePledge}
            onChange={(e) => setBottlePledge(e.target.checked)}
          />
          <span>{t("auth.bottlePledgeAlt")}</span>
        </label>

        {error ? <p className="text-sm text-[var(--wine-deep)]">{error}</p> : null}
        {info ? <p className="text-sm text-ink">{info}</p> : null}

        <button
          type="submit"
          disabled={loading}
          className="btn btn-primary min-h-[52px] w-full text-base"
        >
          {loading ? t("auth.creating") : t("auth.createMyCellar")}
        </button>
      </form>
      <AuthDivider />
      <GoogleAuthButton
        next="/cava"
        intent="signup"
        inviteCode={inviteCode}
        onBeforeOAuth={async () => {
          setError(null);
          trackSignupStarted("google");
          const normalized = await validateOptionalInvite(inviteCode);
          if (normalized === null) return false;
          if (normalized) storePendingInvite(normalized);
          return true;
        }}
      />
      <p className="text-center text-sm text-ink-soft">
        {t("auth.haveAccount")}{" "}
        <Link href="/login" className="text-ink underline-offset-2 hover:underline">
          {t("auth.enter")}
        </Link>
      </p>
    </div>
  );
}
