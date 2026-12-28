"use client";

import { useEffect } from "react";
import { useAuth } from "@/lib/auth-store";
import { captureAttribution, consumeOAuthIntent, track } from "@/lib/telemetry";

/** Session attribution on first load + Google sign-in completion after the redirect. */
export function TelemetryBoot() {
  const { ready, user } = useAuth();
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

  return null;
}
