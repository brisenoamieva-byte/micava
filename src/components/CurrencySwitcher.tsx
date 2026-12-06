"use client";

import { useT } from "@/lib/i18n";
import { useMoney } from "@/lib/money-provider";
import type { DisplayCurrency } from "@/lib/money";

export function CurrencySwitcher({ className = "" }: { className?: string }) {
  const t = useT();
  const { display, setDisplay } = useMoney();

  function onChange(next: DisplayCurrency) {
    if (next === display) return;
    setDisplay(next);
  }

  const callerSetsDisplay = /(?:^|\s)(?:[\w-]+:)*(?:hidden|inline-flex|flex)(?:\s|$)/.test(
    className
  );

  return (
    <div
      className={[
        callerSetsDisplay ? "" : "inline-flex",
        "items-center rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.55)] p-0.5",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
      role="group"
      aria-label={t("common.currency")}
    >
      {(["USD", "MXN"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => onChange(code)}
          className={[
            "min-h-[32px] rounded-[8px] px-2.5 text-xs transition",
            display === code
              ? "bg-[rgba(110,31,44,0.12)] font-medium text-ink"
              : "text-ink-soft hover:text-ink",
          ].join(" ")}
          aria-pressed={display === code}
        >
          {code}
        </button>
      ))}
    </div>
  );
}
