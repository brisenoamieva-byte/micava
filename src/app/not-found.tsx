"use client";

import Link from "next/link";
import { StatusScreen } from "@/components/StatusScreen";
import { useT } from "@/lib/i18n";

export default function NotFound() {
  const t = useT();
  return (
    <StatusScreen title={t("status.notFoundTitle")} body={t("status.notFoundBody")}>
      <Link href="/" className="btn btn-primary min-h-[44px] px-4 text-sm">
        {t("status.home")}
      </Link>
      <Link href="/cava" className="btn btn-ghost min-h-[44px] px-4 text-sm">
        {t("status.cellar")}
      </Link>
    </StatusScreen>
  );
}
