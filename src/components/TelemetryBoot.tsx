"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/auth-store";
import { useLocale } from "@/lib/i18n";
import { captureAttribution, consumeOAuthIntent, track } from "@/lib/telemetry";

/** Session attribution on first load + Google sign-in completion after the redirect. */
export function TelemetryBoot() {
  const { ready, user } = useAuth();
  const { locale } = useLocale();
  const userId = user?.id ?? null;

  useEffect(() => {
    captureAttribution();
  }, []);

  useEffect(() => {
    if (!ready) return;
    const intent = consumeOAuthIntent();
    if (!intent || !userId) return;
    track(intent === "signup" ? "signup_completed" : "login_completed", {
      method: "google",
    });
  }, [ready, userId]);

  useEffect(() => {
    if (!ready || !userId) return;
    const key = `cavatale.locale.synced.${userId}.${locale}`;
    try {
      if (sessionStorage.getItem(key) === "1") return;
    } catch {
      /* private mode */
    }
    void fetch("/api/profile/locale", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ locale }),
    })
      .then((res) => {
        if (!res.ok) return;
        try {
          sessionStorage.setItem(key, "1");
        } catch {
          /* ignore */
        }
      })
      .catch(() => undefined);
  }, [ready, userId, locale]);

  return null;
}
