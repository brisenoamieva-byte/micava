// Renders one wine of the "Bottle Stories" series from docs/instagram/wine-stories/wines/<name>/wine.json
// into wines/<name>/out/, ready to upload:
//   1-carousel/slide-01…07.jpg       feed carousel, 1080×1440 (3:4)
//   2-stories/story-01…07.jpg        Instagram Stories, 1080×1920
//   3-sticker-guides/guide-01…07.jpg the stories with sticker placement boxes (reference, not for upload)
//   4-reel/reel.mp4 + cover.jpg      ~20 s silent Reel, 1080×1920 (needs ffmpeg in PATH; add music in Instagram)
//   preview-*.jpg                    contact sheets
// Usage: node scripts/build-wine-story.mjs <wine-folder-name>
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = path.join(root, "docs/instagram/wine-stories");
const templateDir = path.join(base, "template");
const FRAMES = 7;
const SIZES = { story: [1080, 1920], feed: [1080, 1440] };

const name = process.argv[2];
if (!name) {
  console.error("Usage: node scripts/build-wine-story.mjs <wine-folder-name>");
  process.exit(1);
}
const wineDir = path.join(base, "wines", name);
const outDir = path.join(wineDir, "out");
const dirs = { feed: "1-carousel", story: "2-stories", guide: "3-sticker-guides", reel: "4-reel" };
rmSync(outDir, { recursive: true, force: true });
for (const d of Object.values(dirs)) mkdirSync(path.join(outDir, d), { recursive: true });

const chrome = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
].find(existsSync);
if (!chrome) throw new Error("Chrome or Edge not found");

async function ensureMarks() {
  if (existsSync(path.join(templateDir, "mark.png")) && existsSync(path.join(templateDir, "mark-cream.png"))) return;
  const src = await sharp(path.join(root, "public/brand/cavatale-mark.png"))
    .resize(256, 256)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { data, info } = src;
  const isBottle = (i) => {
    const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
    return r > 70 && r < 200 && g < 90 && b < 110 && r > g + 30;
  };
  const seen = new Uint8Array(info.width * info.height);
  const stack = [];
  const push = (x, y) => {
    if (x < 0 || y < 0 || x >= info.width || y >= info.height) return;
    const p = y * info.width + x;
    if (seen[p] || isBottle(p * 4)) return;
    seen[p] = 1;
    stack.push(p);
  };
  for (let x = 0; x < info.width; x++) {
    push(x, 0);
    push(x, info.height - 1);
  }
  for (let y = 0; y < info.height; y++) {
    push(0, y);
    push(info.width - 1, y);
  }
  while (stack.length) {
    const p = stack.pop();
    data[p * 4 + 3] = 0;
    const x = p % info.width;
    const y = Math.floor(p / info.width);
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  const raw = { raw: { width: info.width, height: info.height, channels: 4 } };
  await sharp(Buffer.from(data), raw).trim({ threshold: 1 }).png().toFile(path.join(templateDir, "mark.png"));

  // Wine backgrounds get the inverted mark: cream bottle, wine speech bubble.
  const inv = Buffer.from(data);
  for (let i = 0; i < inv.length; i += 4) {
    if (inv[i + 3] === 0) continue;
    const [r, g, b] = isBottle(i) ? [244, 239, 230] : [122, 25, 41];
    inv[i] = r;
    inv[i + 1] = g;
    inv[i + 2] = b;
  }
  await sharp(inv, raw).trim({ threshold: 1 }).png().toFile(path.join(templateDir, "mark-cream.png"));
}

await ensureMarks();

const data = JSON.parse(readFileSync(path.join(wineDir, "wine.json"), "utf8"));
data.photo.file = `../${data.photo.file}`;

// Same weights as src/lib/cavatale-rating.ts; the axes must reproduce the official score.
const axes = data.verdict.axes;
const weights = axes.market != null
  ? { market: 0.5, taste: 0.22, originality: 0.12, story: 0.09, table: 0.07 }
  : { taste: 0.4, originality: 0.2, story: 0.2, table: 0.2 };
const total = Math.round(
  Object.entries(weights).reduce((t, [k, w]) => t + Math.round(axes[k] * w * 10) / 10, 0) * 10
) / 10;
if (Math.abs(total - data.verdict.score) > 0.05) {
  throw new Error(`verdict.axes add up to ${total}, but verdict.score is ${data.verdict.score}`);
}
const relTemplate = path.relative(outDir, templateDir).split(path.sep).join("/");
const html = readFileSync(path.join(templateDir, "story.html"), "utf8")
  .replaceAll("__T__", relTemplate)
  .replace("/*__DATA__*/null", JSON.stringify(data));
const renderFile = path.join(outDir, "_render.html");
writeFileSync(renderFile, html);
const url = pathToFileURL(renderFile).href;
const tmp = path.join(outDir, "_tmp.png");

async function render(hash, file, [w, h], quality) {
  execFileSync(chrome, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    "--force-device-scale-factor=1",
    `--window-size=${w},${h}`,
    "--virtual-time-budget=4000",
    "--allow-file-access-from-files",
    `--screenshot=${tmp}`,
    `${url}#${hash}`,
  ], { stdio: "ignore" });
  await sharp(tmp).resize(w, h).jpeg({ quality, mozjpeg: true, chromaSubsampling: "4:4:4" }).toFile(file);
  return file;
}

async function sheet(files, [w, h], out) {
  const tw = 300;
  const th = Math.round((tw * h) / w);
  const gap = 20;
  const tiles = await Promise.all(files.map((f) => sharp(f).resize(tw, th).toBuffer()));
  await sharp({
    create: { width: gap + files.length * (tw + gap), height: th + gap * 2, channels: 3, background: "#d9d2c6" },
  })
    .composite(tiles.map((input, i) => ({ input, left: gap + i * (tw + gap), top: gap })))
    .jpeg({ quality: 88 })
    .toFile(out);
}

const sets = { story: [], guide: [], feed: [] };
for (let i = 1; i <= FRAMES; i++) {
  const nn = String(i).padStart(2, "0");
  sets.feed.push(await render(`feed-${i}`, path.join(outDir, dirs.feed, `slide-${nn}.jpg`), SIZES.feed, 94));
  sets.story.push(await render(`story-${i}`, path.join(outDir, dirs.story, `story-${nn}.jpg`), SIZES.story, 94));
  sets.guide.push(await render(`story-${i}-guide`, path.join(outDir, dirs.guide, `guide-${nn}.jpg`), SIZES.story, 80));
}
// Reel: full-bleed hook, then the feed slides at 0.88 on their own background color, which keeps
// every line clear of the Reels caption (bottom ~400px) and the action buttons (right ~120px).
const REEL_SCALE = 0.88;
const REEL_TOP = 169;
const REEL_SECONDS = [2.2, 3.2, 3.6, 4.0, 3.0, 2.6, 3.2];
const FADE = 0.35;
const reelDir = path.join(outDir, dirs.reel);
const reelFrames = [await render("reel-1", path.join(reelDir, "cover.jpg"), SIZES.story, 94)];
for (let i = 2; i <= FRAMES; i++) {
  const slide = sets.feed[i - 1];
  const w = Math.round(SIZES.feed[0] * REEL_SCALE);
  const h = Math.round(SIZES.feed[1] * REEL_SCALE);
  const { data: px } = await sharp(slide).extract({ left: 4, top: 4, width: 1, height: 1 }).raw().toBuffer({ resolveWithObject: true });
  const file = path.join(outDir, `_reel-${i}.png`);
  await sharp({ create: { width: SIZES.story[0], height: SIZES.story[1], channels: 3, background: { r: px[0], g: px[1], b: px[2] } } })
    .composite([{ input: await sharp(slide).resize(w, h).toBuffer(), left: Math.round((SIZES.story[0] - w) / 2), top: REEL_TOP }])
    .png()
    .toFile(file);
  reelFrames.push(file);
}
const fps = 30;
const inputs = reelFrames.flatMap((f) => ["-i", f]);
const clips = reelFrames.map((_, i) => {
  const frames = Math.round(REEL_SECONDS[i] * fps);
  return `[${i}:v]scale=2160:3840,zoompan=z='1+0.035*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=${fps},setsar=1[v${i}]`;
});
let last = "v0";
let offset = 0;
const fades = [];
for (let i = 1; i < reelFrames.length; i++) {
  offset += REEL_SECONDS[i - 1] - FADE;
  const out = i === reelFrames.length - 1 ? "reel" : `x${i}`;
  fades.push(`[${last}][v${i}]xfade=transition=fade:duration=${FADE}:offset=${offset.toFixed(2)}[${out}]`);
  last = out;
}
execFileSync("ffmpeg", [
  "-y", "-loglevel", "error", ...inputs,
  "-filter_complex", [...clips, ...fades].join(";"),
  "-map", "[reel]", "-c:v", "libx264", "-preset", "slow", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(fps), "-movflags", "+faststart",
  path.join(reelDir, "reel.mp4"),
]);
for (const f of reelFrames.slice(1)) unlinkSync(f);

await sheet(sets.story, SIZES.story, path.join(outDir, "preview-story.jpg"));
await sheet(sets.guide, SIZES.story, path.join(outDir, "preview-guide.jpg"));
await sheet(sets.feed, SIZES.feed, path.join(outDir, "preview-feed.jpg"));
unlinkSync(tmp);
console.log(`wrote ${FRAMES} carousel slides, stories, sticker guides and the Reel to ${path.relative(root, outDir)}`);
