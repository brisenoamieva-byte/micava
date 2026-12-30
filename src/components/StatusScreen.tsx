"use client";

import type { ReactNode } from "react";
import { BrandMark } from "@/components/BrandMark";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";

type Props = {
  title: string;
  body: string;
  /** Buttons or links that get the visitor moving again. */
  children: ReactNode;
};

/** Full-page message for "not found" and "something broke". */
export function StatusScreen({ title, body, children }: Props) {
  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-md flex-col px-5 pb-10 pt-[max(2rem,env(safe-area-inset-top))]">
        <div className="flex items-center justify-between gap-3">
          <BrandMark size="sm" />
          <LanguageSwitcher compact />
        </div>
        <div className="mt-12 flex flex-1 flex-col justify-center">
          <h1 className="display text-3xl text-ink">{title}</h1>
          <p className="mt-3 text-base leading-relaxed text-ink-soft">{body}</p>
          <div className="mt-8 flex flex-wrap gap-2">{children}</div>
        </div>
      </div>
    </main>
  );
}
