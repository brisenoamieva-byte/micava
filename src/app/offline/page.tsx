import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Offline — Cavatale",
  description: "You're offline. Cavatale will be back when your connection returns.",
};

export default function OfflinePage() {
  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto flex min-h-[100dvh] max-w-md flex-col justify-center px-5 py-10">
        <h1 className="display text-4xl text-ink">You&rsquo;re offline</h1>
        <p className="mt-4 text-base leading-relaxed text-ink-soft">
          Cavatale needs a connection to load your cellar and tell stories. Check
          your signal and try again.
        </p>
        <p lang="es" className="mt-6 text-base leading-relaxed text-ink-soft">
          <span className="block font-medium text-ink">Sin conexión</span>
          Cavatale necesita internet para cargar tu cava y contar historias.
          Revisa tu señal e inténtalo de nuevo.
        </p>
        <Link href="/" className="btn btn-primary mt-8 min-h-[48px] w-full text-base">
          Try again · Reintentar
        </Link>
      </div>
    </main>
  );
}
