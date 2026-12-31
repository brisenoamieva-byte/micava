"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/types";

type Props = {
  open: boolean;
  onClose: () => void;
  /** Runs once the account is gone: sign out and leave the page. */
  onDeleted: () => void;
};

/** The language choice stays; everything else of this account leaves the browser. */
function clearLocalData() {
  try {
    for (const key of Object.keys(localStorage)) {
      if (/^(micava|cavatale)\./.test(key) && key !== LOCALE_STORAGE_KEY) {
        localStorage.removeItem(key);
      }
    }
  } catch {
    /* storage blocked: nothing to clear */
  }
}

export function DeleteAccountModal({ open, onClose, onDeleted }: Props) {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  if (!open) return null;

  const word = t("deleteAccount.word");
  const matches = typed.trim().toLowerCase() === word.toLowerCase();

  function close() {
    if (busy) return;
    setTyped("");
    setFailed(false);
    onClose();
  }

  async function remove() {
    if (!matches || busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/delete-account", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true }),
      });
      if (!res.ok) throw new Error(String(res.status));
      clearLocalData();
      onDeleted();
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(20,18,16,0.45)] p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-account-title"
      onClick={close}
    >
      <form
        className="panel w-full max-w-md rounded-t-[18px] p-4 sm:rounded-[14px] sm:p-5"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          void remove();
        }}
      >
        <h2 id="delete-account-title" className="display text-2xl text-ink">
          {t("deleteAccount.title")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-ink-soft">{t("deleteAccount.lead")}</p>
        <label className="mt-4 block text-sm text-ink">
          {t("deleteAccount.typeWord", { word })}
          <input
            value={typed}
            disabled={busy}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => setTyped(e.target.value)}
            className="mt-2 min-h-[48px] w-full rounded-[10px] border border-[var(--line)] bg-[rgba(255,252,247,0.9)] px-3 text-base text-ink outline-none focus:border-[rgba(122,36,48,0.45)]"
          />
        </label>
        {failed ? (
          <p className="mt-2 text-sm text-[var(--wine-deep)]" role="alert">
            {t("deleteAccount.failed")}
          </p>
        ) : null}
        <div className="mt-4 grid gap-2">
          <button
            type="submit"
            className="btn btn-primary min-h-[48px] w-full text-base disabled:opacity-45"
            disabled={!matches || busy}
          >
            {busy ? t("deleteAccount.busy") : t("deleteAccount.confirm")}
          </button>
          <button
            type="button"
            className="btn btn-ghost min-h-[48px] w-full text-base"
            disabled={busy}
            onClick={close}
          >
            {t("deleteAccount.keep")}
          </button>
        </div>
      </form>
    </div>
  );
}
