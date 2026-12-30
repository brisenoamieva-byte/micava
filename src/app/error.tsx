"use client";

import { useEffect } from "react";
import { StatusScreen } from "@/components/StatusScreen";
import { useT } from "@/lib/i18n";

export default function AppError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  const t = useT();

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <StatusScreen title={t("status.errorTitle")} body={t("status.errorBody")}>
      <button
        type="button"
        onClick={() => unstable_retry()}
        className="btn btn-primary min-h-[44px] px-4 text-sm"
      >
        {t("status.retry")}
      </button>
      {/* Full page load on purpose: it also clears whatever state broke. */}
      <button
        type="button"
        onClick={() => window.location.assign("/")}
        className="btn btn-ghost min-h-[44px] px-4 text-sm"
      >
        {t("status.home")}
      </button>
    </StatusScreen>
  );
}
