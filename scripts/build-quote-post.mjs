import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public/instagram");
const W = 1080;
const H = 1440;
const serif = "Georgia, 'Times New Roman', serif";

const source = await sharp(path.join(root, "public/brand/cavatale-mark.png"))
  .resize(280, 280)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { data, info } = source;
const seen = new Uint8Array(info.width * info.height);

function isBottle(i) {
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  return r > 70 && r < 200 && g < 90 && b < 110 && r > g + 30;
}
const stack = [];
function push(x, y) {
  if (x < 0 || y < 0 || x >= info.width || y >= info.height) return;
  const p = y * info.width + x;
  if (seen[p] || isBottle(p * 4)) return;
  seen[p] = 1;
  stack.push(p);
}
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

// Invert the mark for the wine field: cream bottle, red speech bubble.
for (let i = 0; i < data.length; i += 4) {
  if (data[i + 3] === 0) continue;
  const r = data[i];
  const g = data[i + 1];
  const b = data[i + 2];
  const redBottle = r > 70 && r < 200 && g < 90 && b < 110 && r > g + 30;
  if (redBottle) {
    data[i] = 244;
    data[i + 1] = 239;
    data[i + 2] = 230;
  } else {
    data[i] = 122;
    data[i + 1] = 25;
    data[i + 2] = 41;
  }
}

const markPng = await sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
})
  .resize(92, 92)
  .png()
  .toBuffer();

function esc(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function line(y, size, body, opacity = 1) {
  return `<text x="540" y="${y}" font-family="${serif}" font-size="${size}" fill="#F4EFE6" fill-opacity="${opacity}" text-anchor="middle">${esc(body)}</text>`;
}

const svg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <rect x="36" y="28" width="1008" height="1384" fill="none" stroke="#F4EFE6" stroke-opacity="0.28" stroke-width="1.5"/>
  <text x="540" y="210" font-family="${serif}" font-size="15" fill="#F4EFE6" fill-opacity="0.72" text-anchor="middle" letter-spacing="6">AT THE TABLE</text>
  ${line(620, 44, "I wonder if that bottle")}
  ${line(690, 44, "in the cellar is also")}
  ${line(760, 44, "thinking about me")}
  ${line(830, 44, "right now.")}
  <text x="540" y="1348" font-family="${serif}" font-size="22" fill="#F4EFE6" fill-opacity="0.7" text-anchor="middle">cavatale.com</text>
</svg>`);

mkdirSync(outDir, { recursive: true });
await sharp({
  create: {
    width: W,
    height: H,
    channels: 3,
    background: { r: 122, g: 25, b: 41 }, // #7A1929
  },
})
  .composite([
    { input: markPng, left: Math.round((W - 92) / 2), top: 88 },
    { input: svg, left: 0, top: 0 },
  ])
  .jpeg({ quality: 92, mozjpeg: true })
  .toFile(path.join(outDir, "cavatale-quote.jpg"));

console.log("wrote cavatale-quote.jpg");
