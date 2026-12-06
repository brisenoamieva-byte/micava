"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/lib/i18n";

type ProviderSlice = {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedUsd: number;
};

type UsagePayload = {
  calls: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  estimatedUsd: number;
  byProvider?: {
    kimi?: ProviderSlice;
    gemini?: ProviderSlice;
    other?: ProviderSlice;
  };
  total?: ProviderSlice;
  error?: string;
};

function formatUsd(n: number): string {
  if (n > 0 && n < 0.01) return "< $0.01";
  return `$${n.toFixed(n < 1 ? 3 : 2)}`;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}k`;
  return String(n);
}

/** Month-to-date spend for the signed-in user. Totals only. */
export function KimiUsageHint() {
  const { locale } = useLocale();
  const en = locale === "en";
  const [data, setData] = useState<UsagePayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch("/api/kimi-usage");
        const json = (await res.json()) as UsagePayload & { error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setData(null);
          return;
        }
        setData(json);
      } catch {
        if (!cancelled) setData(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data || data.calls <= 0) return null;

  const totalUsd = data.total?.estimatedUsd ?? data.estimatedUsd;
  const totalTok = data.total?.totalTokens ?? data.totalTokens;
  const title = [
    en ? "Estimated use this month" : "Uso estimado este mes",
    `Total: ${formatTokens(totalTok)} tok · ~${formatUsd(totalUsd)}`,
  ].join("\n");

  return (
    <span title={title}>
      {en ? "This month" : "Este mes"}
      {" · "}
      {formatTokens(totalTok)} tok · ~{formatUsd(totalUsd)}
    </span>
  );
}
