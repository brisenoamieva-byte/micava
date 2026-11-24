"use client";

import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { useT } from "@/lib/i18n";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & {
  label: ReactNode;
};

export function PasswordInput({ label, className, id, name, ...rest }: Props) {
  const t = useT();
  const [visible, setVisible] = useState(false);
  const autoId = useId();
  const inputId = id ?? (typeof name === "string" ? name : autoId);

  return (
    <div className="block">
      <label
        htmlFor={inputId}
        className="micro-label mb-1 flex items-center justify-between gap-2 text-ink-soft"
      >
        {typeof label === "string" ? <span>{label}</span> : label}
      </label>
      <div className="relative">
        <input
          {...rest}
          id={inputId}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={rest.autoComplete}
          className={
            className ??
            "w-full min-h-[48px] rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] py-2 pl-3 pr-16 outline-none focus:border-[rgba(122,36,48,0.45)]"
          }
        />
        <button
          type="button"
          className="absolute inset-y-0 right-0 flex min-w-[48px] items-center justify-center px-3 text-sm text-ink-soft underline-offset-2 hover:text-ink hover:underline"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? t("auth.hidePassword") : t("auth.showPassword")}
          aria-pressed={visible}
        >
          {visible ? t("auth.hidePassword") : t("auth.showPassword")}
        </button>
      </div>
    </div>
  );
}
