"use client";

import Link from "next/link";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLocale } from "@/lib/i18n";
import { PUBLIC_SIGNUP_HREF } from "@/lib/share-wine";

export function PublicCavaBar({
  signedIn,
  isOwnCava,
}: {
  signedIn: boolean;
  isOwnCava: boolean;
}) {
  const { locale } = useLocale();
  const en = locale === "en";
  return (
    <header className="mb-6 flex items-center justify-between gap-3">
      <BrandMark size="sm" />
      <div className="flex items-center gap-2">
        <LanguageSwitcher compact />
        {signedIn ? (
          <Link href="/cava" className="btn btn-ghost min-h-[40px] px-3 text-sm">
            {isOwnCava
              ? en
                ? "Edit my cellar"
                : "Editar mi cava"
              : en
                ? "My cellar"
                : "Mi cava"}
          </Link>
        ) : (
          <Link
            href={PUBLIC_SIGNUP_HREF}
            className="btn btn-primary min-h-[40px] px-3 text-sm"
          >
            {en ? "Create my cellar" : "Crear mi cava"}
          </Link>
        )}
      </div>
    </header>
  );
}

export function PublicCavaUnavailable() {
  const { locale } = useLocale();
  return (
    <p className="mt-8 text-sm text-ink-soft">
      {locale === "en"
        ? "This cellar isn’t available right now."
        : "Esta cava no está disponible en este momento."}
    </p>
  );
}
