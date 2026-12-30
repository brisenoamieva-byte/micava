"use client";

import { useEffect } from "react";
import "./globals.css";

/**
 * Last resort: the root layout itself failed, so there is no language provider.
 * Both languages are shown, like the offline page.
 */
export default function GlobalError({
  error,
  unstable_retry,
}: {
  error: Error & { digest?: string };
  unstable_retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <html lang="en">
      <body className="min-h-full antialiased">
        <title>Something went wrong — Cavatale</title>
        <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col justify-center px-5 py-10">
          <h1 className="display text-4xl text-ink">Something went wrong</h1>
          <p className="mt-4 text-base leading-relaxed text-ink-soft">
            Cavatale couldn&rsquo;t load. Please try again.
          </p>
          <p lang="es" className="mt-6 text-base leading-relaxed text-ink-soft">
            <span className="block font-medium text-ink">Algo falló</span>
            Cavatale no pudo cargar. Inténtalo de nuevo.
          </p>
          <button
            type="button"
            onClick={() => unstable_retry()}
            className="btn btn-primary mt-8 min-h-[48px] w-full text-base"
          >
            Try again · Reintentar
          </button>
        </main>
      </body>
    </html>
  );
}
