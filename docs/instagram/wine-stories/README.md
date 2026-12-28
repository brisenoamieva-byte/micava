# Cavatale · Bottle Stories

An Instagram series: one wine per post, numbered (`No. 001`, `No. 002`…), always in **English**.
Each wine produces two sets from the same data:

- **Stories** (7 × 1080×1920): reach and the winery (mention stickers notify them and let them reshare in one tap).
- **Feed carousel** (7 × 1080×1440, 3:4): saves, comments, caption, tags and a Collab invite to the winery.

## Make a new wine

1. Copy `wines/podere-414-morellino-2023/` to `wines/<winery>-<wine>-<vintage>/`, delete its `out/`.
2. `assets/bottle.jpg`: the user's bottle photo (vertical, label sharp, ≥ 1200×1600).
3. Read the Cavatale screenshots (any language) and transcribe them **into English** in `wine.json`:
   - `verdict`: score, `axes` (see below), status + `statusKey` (`young` | `ready` | `peak` | `late`), window, peak, price.
     If Cavatale's drinking window looks implausible for the style, set `window` to `""` (frame 4 then shows only the peak) and note it in `publish.md` sources.
   - `app`: what the wine detail screen shows (type · region, flag code, title, winery · vintage, cellar slot, story, pairing, name note).
   - `table`: the "For the table" line and the pairing / grapes / aging rows.
4. Research the winery (see "Research") and write `hook`, `story`, `person`.
5. `node scripts/build-wine-story.mjs <folder>` (about 1 minute).
6. Review `out/preview-feed.jpg`, `out/preview-story.jpg`, `out/preview-guide.jpg`. Open single frames to check text fits.
   Upload from `out/1-carousel/` (feed) and `out/2-stories/`; `out/3-sticker-guides/` shows where each sticker goes.
   `out/4-reel/` has the Reel (`reel.mp4`, silent, ~20 s) and its `cover.jpg`. Check a few frames: `ffmpeg -ss <sec> -i reel.mp4 -frames:v 1 f.png`.
7. Write `publish.md` (copy the previous one): caption, tags, alt text, stickers, DM, sources.

App screens are **rebuilt in HTML** from `app`, never pasted from screenshots. That keeps them sharp and in English.

## Score axes

`verdict.axes` = `{ market, taste, originality, story, table }` (Market, Craft, Place, People, Table), half points 1–5.
Weights match `src/lib/cavatale-rating.ts`:

- No market data (`market: null`): Craft 40 · Place 20 · People 20 · Table 20
- With market data: Market 50 · Craft 22 · Place 12 · People 9 · Table 7

If the user only sends the "How the total is built" bar (percent shares), solve for the scores:
contribution ≈ share × total, score = contribution ÷ weight, snapped to 0.5.
Check that the rounded contributions add up to the total and reproduce the shares.
Example, Podere 414: 37/21/18/24 % of 3.8 gives Craft 3.5, Place 4.0, People 3.5, Table 4.5 (1.4 + 0.8 + 0.7 + 0.9 = 3.8).
The build stops with an error if the axes don't add up to `verdict.score`.

## The seven frames

| # | Background | Frame | Job | Story sticker |
|---|-----------|-------|-----|---------------|
| 1 | Photo | Hook: bottle + a question only the story answers | Stop the tap / swipe | Mention @winery |
| 2 | Cream | The answer: one big symbol (number, name, place) + 2 sentences ending on a cliffhanger + 3 facts | Payoff + keep going | Location |
| 3 | Wine | The person: a real quote, who said it, 1 paragraph, 1 italic kicker | Emotion; what makes wineries reshare | — |
| 4 | Cream | What Cavatale says: score, composition bar, 4–5 axis rows (score × weight = contribution), sum, status · peak · window · price | Show the product's method | — |
| 5 | Wine | For the table: the line to say out loud + pairing / grapes / aging | Shareable | Question |
| 6 | Cream | Your call: label close-up + one decision (feed: two numbered chips, "answer in the comments") | Interaction | Poll |
| 7 | Wine | CTA: "Scan the label. Ask for the story." + two app phones (story + cellar map with the bottle's slot lit) + thanks in the winery's language | Convert | Link + Mention @winery |

If the wine has no person with a verifiable story, frame 3 can tell the place or the label instead (same layout: quote = the label's motto, name = where it comes from). Never invent people.

## Writing rules

- English only, on every frame and in the caption. Thanks line in the winery's language (`Grazie`, `Merci`, `Gracias`, `Danke`, `Obrigado`).
- Hook formulas: *Why is this wine called…? · What does the [symbol] on this label mean? · The story behind [name] starts in [year].*
- One idea per frame, ≤ 30 words of body copy. Frame 2 ends with a line that pulls to frame 3.
- Facts must be verifiable (winery site, catalog, consorzio, importer, press). Cavatale's output is labeled as Cavatale's. List sources in `publish.md`.

## Design rules

- Colors from the app: cream `#F4EFE6`, ink `#1C1416`, wine `#7A1929`, oak `#8C6239`, gold `#C4A574` (on wine only), status blue `#3A6A8C`.
  Axis colors as in the app: Craft `#541220`, Place `#7A1929`, People `#A85A68`, Table `#C09E9E`, Market `#1C1416`.
- Type from the app: Literata (headlines, numbers, quotes) and Nunito (labels, body). Never below 22 px.
- Strict alternation after the photo: cream, wine, cream, wine, cream, wine.
- Two-part frames (3 always; 2 and 5 in the feed): headline at the top, supporting block resting on the footer, so any copy length fills the frame. Stories keep the bottom free on 2 and 5 for stickers.
- Stories: nothing important outside y 236–1640 (Instagram covers the top and the reply bar).
- `<em>` turns one word wine-red (gold on wine frames). One per headline.

## Research checklist (per wine)

- Winery's Instagram handle, verified on its website or official profiles (never guessed).
- The origin of the name / label / number, founders, family, a quote, awards from the last 2 years.
- The DOC/DOCG consorzio handle. Ask the user how the bottle arrived: a shop or importer gets tagged, while a gift or a trip goes into the caption and the DM as the bottle's journey (e.g. "crossed the Atlantic in a suitcase").
- Max 3 tags + Collab invite. Max 5 hashtags: appellation, winery, grape, region, #ItalianWine-style country tag.

## Reel

Built automatically from the same frames: the hook full-bleed (no tap pill), then feed slides 2–7 at 0.88 scale on their own background,
so nothing sits under the Reels caption (bottom ~400 px) or the action buttons (right ~120 px). Slow zoom, 0.35 s crossfades,
durations in `REEL_SECONDS` (script). Silent on purpose: music is added in Instagram from its licensed library.
Post it 2–3 days after the carousel as a second wave, with its own shorter caption (see `publish.md`).

## Posting

- Winery in Europe: 9–10 am Mexico City. Winery in the Americas: 6–8 pm the audience's local time.
- Carousel first (Collab invite to the winery), stories 5 min later, DM to the winery right after.
- Reply to every comment and vote in the first hour; poll results story the next day.
- Every set goes into the **Bottle Stories** Highlight.
