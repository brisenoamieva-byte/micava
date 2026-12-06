"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";

type Props = {
  open: boolean;
  onClose: () => void;
};

export function WriteCavataleModal({ open, onClose }: Props) {
  const t = useT();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");

  if (!open) return null;

  function close() {
    if (busy) return;
    setMessage("");
    setSent(false);
    setError("");
    onClose();
  }

  async function send() {
    const text = message.trim();
    if (text.length < 2) {
      setError(t("cava.writeCavataleEmpty"));
      return;
    }
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: text }),
      });
      if (res.status === 429) {
        setError(t("cava.writeCavataleTooMany"));
        return;
      }
      if (!res.ok) {
        setError(t("cava.writeCavataleFailed"));
        return;
      }
      setSent(true);
    } catch {
      setError(t("cava.writeCavataleFailed"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(20,18,16,0.45)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="write-cavatale-title"
      onClick={close}
    >
      <div
        className="panel w-full max-w-md rounded-t-[18px] p-4 sm:rounded-[14px] sm:p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="write-cavatale-title" className="display text-2xl text-ink">
          {t("cava.writeCavatale")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">
          {t("cava.writeCavataleLead")}
        </p>
        {sent ? (
          <p className="mt-4 text-base text-ink">{t("cava.writeCavataleSent")}</p>
        ) : (
          <label className="mt-4 block">
            <span className="sr-only">{t("cava.writeCavatale")}</span>
            <textarea
              value={message}
              maxLength={1500}
              rows={5}
              placeholder={t("cava.writeCavatalePlaceholder")}
              onChange={(e) => setMessage(e.target.value)}
              className="w-full resize-none rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 py-2 text-base text-ink outline-none focus:border-[rgba(122,36,48,0.45)]"
            />
          </label>
        )}
        {error ? (
          <p className="mt-2 text-sm text-[var(--wine-deep)]" role="alert">
            {error}
          </p>
        ) : null}
        <div className="mt-4">
          {sent ? (
            <button
              type="button"
              className="btn btn-primary min-h-[48px] w-full text-base"
              onClick={close}
            >
              {t("common.close")}
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary min-h-[48px] w-full text-base"
              disabled={busy}
              onClick={() => void send()}
            >
              {busy ? t("cava.writeCavataleSending") : t("cava.writeCavataleSend")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
