import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { WinePageView } from "@/components/WinePages";
import { findWinePage, WINE_PAGES, WINE_PHOTO_SIZE, winePageLabel } from "@/data/wine-pages";

const SITE = "https://cavatale.com";

type PageProps = { params: Promise<{ slug: string }> };

/** Only reviewed wines have a page; any other address reaches notFound(). */
export function generateStaticParams() {
  return WINE_PAGES.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const wine = findWinePage((await params).slug);
  if (!wine) return {};
  const title = `${winePageLabel(wine)}: ${wine.en.title} — Cavatale`;
  const { description, photoAlt } = wine.en;
  const url = `/w/${wine.slug}`;
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "article",
      siteName: "Cavatale",
      url,
      title,
      description,
      images: [{ url: wine.photo, ...WINE_PHOTO_SIZE, alt: photoAlt }],
    },
    twitter: { card: "summary_large_image", title, description, images: [wine.photo] },
  };
}

export default async function WinePublicPage({ params }: PageProps) {
  const wine = findWinePage((await params).slug);
  if (!wine) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: wine.en.title,
    description: wine.en.description,
    image: `${SITE}${wine.photo}`,
    dateModified: wine.reviewedAt,
    mainEntityOfPage: `${SITE}/w/${wine.slug}`,
    about: winePageLabel(wine),
    author: { "@type": "Organization", name: "Cavatale", url: SITE },
    publisher: { "@type": "Organization", name: "Cavatale", url: SITE },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <WinePageView wine={wine} />
    </>
  );
}
