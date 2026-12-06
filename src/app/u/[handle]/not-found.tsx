"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";

export default function PublicHandleNotFound() {
  const { locale } = useLocale();
  const en = locale === "en";
  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pb-10 pt-[max(2rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3">
          <BrandMark size="sm" />
          <LanguageSwitcher compact />
        </div>
        <div className="mt-12 flex flex-1 flex-col justify-center">
          <h1 className="display text-3xl text-ink">
            {en ? "Cellar not found" : "Cava no encontrada"}
          </h1>
          <p className="mt-3 text-sm text-ink-soft">
            {en
              ? "That handle doesn’t exist, or the cellar is no longer public."
              : "Ese handle no existe, o la cava ya no es pública."}
          </p>
          <div className="mt-8 flex flex-wrap gap-2">
            <Link href="/" className="btn btn-primary min-h-[44px] px-4 text-sm">
              {en ? "Go to Cavatale" : "Ir a Cavatale"}
            </Link>
            <Link href="/cava" className="btn btn-ghost min-h-[44px] px-4 text-sm">
              {en ? "My cellar" : "Mi cava"}
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
