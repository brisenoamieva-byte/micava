"use client";

import { useT } from "@/lib/i18n";
import { NO_SOURCES_TEXT, type StorySource } from "@/lib/story-source-link";

/** Where a story comes from, or a plain warning when nobody can tell. */
export function StorySources({
  sources,
  story,
}: {
  sources: StorySource[] | null | undefined;
  story?: string | null;
}) {
  const t = useT();
  if (!sources?.length) {
    // That text already says there are no sources.
    if (story === NO_SOURCES_TEXT.es || story === NO_SOURCES_TEXT.en) return null;
    return <p className="text-sm text-ink-soft">{t("wine.noSources")}</p>;
  }
  const site = (s: StorySource) => new URL(s.url).hostname.replace(/^www\./, "");
  const oncePerSite = sources.filter((s, i) => sources.findIndex((o) => site(o) === site(s)) === i);
  return (
    <p className="text-sm leading-relaxed text-ink-soft">
      {t("wine.sources")}:{" "}
      {oncePerSite.map((s, i) => (
        <span key={s.url}>
          {i > 0 ? " · " : null}
          <a
            href={s.url}
            target="_blank"
            rel="noopener noreferrer nofollow"
            title={s.title}
            className="break-words underline underline-offset-2 hover:text-ink"
          >
            {site(s)}
          </a>
        </span>
      ))}
    </p>
  );
}
