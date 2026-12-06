import sharp from "sharp";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bg = { r: 0xf4, g: 0xef, b: 0xe6 };
const source = await sharp(path.join(root, "public/brand/cavatale-mark.png"))
  .resize(500, 500)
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

const mark = await sharp(data, {
  raw: { width: w, height: h, channels: 4 },
})
  .png()
  .toBuffer();

const svg = Buffer.from(`<svg width="1200" height="630" xmlns="http://www.w3.org/2000/svg">
  <text x="620" y="250" font-family="Georgia, 'Times New Roman', serif" font-size="84" font-weight="700" fill="#7A1929">Cavatale</text>
  <text x="620" y="330" font-family="Georgia, 'Times New Roman', serif" font-size="36" fill="#1C1416">Qué decir del vino en la mesa.</text>
  <text x="620" y="400" font-family="Georgia, 'Times New Roman', serif" font-size="28" fill="#8C6239">cavatale.com</text>
</svg>`);

await sharp({
  create: {
    width: 1200,
    height: 630,
    channels: 3,
    background: "#F4EFE6",
  },
})
  .composite([
    { input: mark, left: 64, top: 65 },
    { input: svg, left: 0, top: 0 },
  ])
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile(path.join(root, "public/og.jpg"));

const out = await sharp(path.join(root, "public/og.jpg")).metadata();
console.log(out.width, out.height, out.format);
