import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bg = { r: 0xf4, g: 0xef, b: 0xe6 };
const source = await sharp(path.join(root, "public/brand/cavatale-mark.png"))
  .resize(640, 640)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { data, info } = source;
const w = info.width;
const h = info.height;
const seen = new Uint8Array(w * h);

function isBottle(i) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  return r > 70 && r < 200 && g < 90 && b < 110 && r > g + 30;
}

const stack = [];
function push(x, y) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const p = y * w + x;
  if (seen[p] || isBottle(p * 4)) return;
  seen[p] = 1;
  stack.push(p);
}
for (let x = 0; x < w; x++) {
  push(x, 0);
  push(x, h - 1);
}
for (let y = 0; y < h; y++) {
  push(0, y);
  push(w - 1, y);
}
while (stack.length) {
  const p = stack.pop();
  const i = p * 4;
  data[i] = bg.r;
  data[i + 1] = bg.g;
  data[i + 2] = bg.b;
  data[i + 3] = 255;
  const x = p % w;
  const y = Math.floor(p / w);
  push(x + 1, y);
  push(x - 1, y);
  push(x, y + 1);
  push(x, y - 1);
}

const mark = await sharp(data, { raw: { width: w, height: h, channels: 4 } })
  .png()
  .toBuffer();

/**
 * Feed posts in the Instagram app are 3:4 (1080×1440). The profile grid is the
 * same shape. 4:5 (1080×1350) is the safe size for ads and schedulers.
 * One centered stack, so neither crop leaves a hole or cuts the sentence.
 */
function storyLayout(width, height, markSize) {
  const hSize = Math.round(width * 0.098);
  const sub = Math.round(width * 0.034);
  const line = Math.round(hSize * 1.08);
  const subLine = Math.round(sub * 1.45);
  const block =
    markSize + 56 + 28 + 40 + line * 2 + 48 + subLine * 2 + 64 + 28;
  let y = Math.round((height - block) / 2);
  const bottleTop = y;
  y += markSize + 56 + 22;
  const brow = y;
  y += 28 + 40 + hSize;
  const h1 = y;
  const h2 = h1 + line;
  const a = h2 + 48 + sub;
  const b = a + subLine;
  const url = b + 64 + 22;
  return { bottleTop, brow, h1, h2, a, b, url, hSize, sub };
}

function storySvg(width, height, layout) {
  const cx = width / 2;
  const serif = "Georgia, 'Times New Roman', serif";
  const L = layout;
  return Buffer.from(`<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <text x="${cx}" y="${L.brow}" text-anchor="middle" font-family="${serif}" font-size="22" letter-spacing="6" fill="#8C6239">AT THE TABLE</text>
    <text x="${cx}" y="${L.h1}" text-anchor="middle" font-family="${serif}" font-size="${L.hSize}" font-weight="700" fill="#7A1929">Cavatale tells</text>
    <text x="${cx}" y="${L.h2}" text-anchor="middle" font-family="${serif}" font-size="${L.hSize}" font-weight="700" fill="#7A1929">the story.</text>
    <text x="${cx}" y="${L.a}" text-anchor="middle" font-family="${serif}" font-size="${L.sub}" fill="#1C1416">Scan the label.</text>
    <text x="${cx}" y="${L.b}" text-anchor="middle" font-family="${serif}" font-size="${L.sub}" fill="#1C1416">Know what to say.</text>
    <text x="${cx}" y="${L.url}" text-anchor="middle" font-family="${serif}" font-size="26" fill="#8C6239">cavatale.com</text>
  </svg>`);
}

async function card(width, height, file, markSize) {
  const layout = storyLayout(width, height, markSize);
  const sized = await sharp(mark).resize(markSize, markSize).png().toBuffer();
  await sharp({
    create: { width, height, channels: 3, background: "#F4EFE6" },
  })
    .composite([
      {
        input: sized,
        left: Math.round((width - markSize) / 2),
        top: layout.bottleTop,
      },
      { input: storySvg(width, height, layout), left: 0, top: 0 },
    ])
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(path.join(root, "public/instagram", file));
}

mkdirSync(path.join(root, "public/instagram"), { recursive: true });
await card(1080, 1440, "cavatale-feed.jpg", 560);
await card(1080, 1350, "cavatale-4x5.jpg", 500);
await card(1080, 1080, "cavatale-1x1.jpg", 320);
console.log("wrote instagram images");
