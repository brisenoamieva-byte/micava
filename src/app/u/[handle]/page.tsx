import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { BrandMark } from "@/components/BrandMark";
import {
  PublicCavaBar,
  PublicCavaUnavailable,
} from "@/components/PublicCavaBar";
import { PublicCellarView } from "@/components/PublicCellarView";
import { LOCALE_COOKIE } from "@/lib/i18n";
import {
  PUBLIC_WINE_COLS,
  PUBLIC_WINE_COLS_BASIC,
  type NetworkProfile,
  type PublicWine,
} from "@/lib/network";
import {
  isValidPublicHandle,
  normalizePublicHandle,
} from "@/lib/public-handle";
import { createClient } from "@/lib/supabase/server";

const PROFILE_COLS =
  "id, display_name, public_handle, country, city, bio, network_visible, cava_public, network_updated_at";

type PageProps = {
  params: Promise<{ handle: string }>;
};

function supabaseEnvReady(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

async function requestLocale(): Promise<"es" | "en"> {
  const jar = await cookies();
  return jar.get(LOCALE_COOKIE)?.value === "es" ? "es" : "en";
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { handle: raw } = await params;
  const handle = normalizePublicHandle(raw);
  const en = (await requestLocale()) === "en";
  if (!isValidPublicHandle(handle)) {
    return {
      title: en ? "Cellar not found — Cavatale" : "Cava no encontrada — Cavatale",
    };
  }

  const url = `https://cavatale.com/u/${handle}`;
  let displayName = `@${handle}`;
  let bottleCount: number | null = null;

  if (supabaseEnvReady()) {
    try {
      const supabase = await createClient();
      const { data: profile } = await supabase
        .from("profiles")
        .select("id, display_name")
        .eq("public_handle", handle)
        .eq("cava_public", true)
        .maybeSingle();

      if (profile) {
        displayName =
          (profile.display_name as string | null)?.trim() || `@${handle}`;
        const { count } = await supabase
          .from("public_wines")
          .select("id", { count: "exact", head: true })
          .eq("user_id", profile.id as string);
        bottleCount = count ?? 0;
      }
    } catch {
      /* metadata still falls back to handle-only copy */
    }
  }

  const title = en
    ? `${displayName} (@${handle}) — Cellar on Cavatale`
    : `${displayName} (@${handle}) — Cava en Cavatale`;
  const description =
    bottleCount == null
      ? en
        ? `Explore ${displayName}'s public cellar on Cavatale. Create yours free.`
        : `Explora la cava pública de ${displayName} en Cavatale. Crea la tuya gratis.`
      : bottleCount === 1
        ? en
          ? `1 bottle in ${displayName}'s public cellar. Explore it and create yours free on Cavatale.`
          : `1 botella en la cava pública de ${displayName}. Explórala y crea la tuya gratis en Cavatale.`
        : en
          ? `${bottleCount} bottles in ${displayName}'s public cellar. Explore it and create yours free on Cavatale.`
          : `${bottleCount} botellas en la cava pública de ${displayName}. Explórala y crea la tuya gratis en Cavatale.`;

  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "profile",
      locale: en ? "en_US" : "es_MX",
      siteName: "Cavatale",
      url,
      title,
      description,
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
    },
  };
}

export default async function PublicHandlePage({ params }: PageProps) {
  const { handle: raw } = await params;
  const handle = normalizePublicHandle(raw);

  if (!isValidPublicHandle(handle)) {
    notFound();
  }

  if (!supabaseEnvReady()) {
    return (
      <main className="grain relative min-h-screen min-h-[100dvh]">
        <div className="relative z-10 mx-auto max-w-2xl px-5 py-10">
          <BrandMark size="sm" />
          <PublicCavaUnavailable />
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { data: profileRow, error: profileError } = await supabase
    .from("profiles")
    .select(PROFILE_COLS)
    .eq("public_handle", handle)
    .eq("cava_public", true)
    .maybeSingle();

  if (profileError || !profileRow) {
    notFound();
  }

  const profile = profileRow as NetworkProfile;
  const isOwnCava = Boolean(user && user.id === profile.id);
  const showSignupCta = !user;

  const withStories = await supabase
    .from("public_wines")
    .select(PUBLIC_WINE_COLS)
    .eq("user_id", profile.id)
    .order("name", { ascending: true })
    .limit(500);

  let wines: PublicWine[] = [];
  if (!withStories.error) {
    wines = (withStories.data as PublicWine[]) ?? [];
  } else if (
    /kimi_summary|kimi_curiosity|kimi_talk_hook|kimi_pairings|column/i.test(
      withStories.error.message
    )
  ) {
    const basic = await supabase
      .from("public_wines")
      .select(PUBLIC_WINE_COLS_BASIC)
      .eq("user_id", profile.id)
      .order("name", { ascending: true })
      .limit(500);
    wines = (basic.data as PublicWine[]) ?? [];
  }

  return (
    <main className="grain relative min-h-screen min-h-[100dvh]">
      <div className="relative z-10 mx-auto max-w-2xl px-5 pb-12 pt-[max(1.5rem,env(safe-area-inset-top))]">
        <PublicCavaBar signedIn={Boolean(user)} isOwnCava={isOwnCava} />
        <PublicCellarView
          profile={profile}
          wines={wines}
          backHref="/"
          backLabel="← Cavatale"
          showSignupCta={showSignupCta}
        />
      </div>
    </main>
  );
}
