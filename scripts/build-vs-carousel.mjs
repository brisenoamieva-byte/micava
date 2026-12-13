import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const W = 1080;
const H = 1440;
const PHOTO_W = 500;
const PHOTO_H = 815;
const PHOTO_LEFT = 536;
const PHOTO_TOP = 280;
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
const markPng = await sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
}).png().toBuffer();

function esc(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function frame() {
  return `<rect x="36" y="28" width="1008" height="1384" fill="none" stroke="#8C6239" stroke-opacity="0.4" stroke-width="1.5"/>`;
}

function text(x, y, size, fill, body, extra = "") {
  return `<text x="${x}" y="${y}" font-family="${serif}" font-size="${size}" fill="${fill}" ${extra}>${esc(body)}</text>`;
}

function slide(parts) {
  return Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    ${frame()}
    ${parts.join("\n")}
  </svg>`);
}

const cover = slide([
  text(540, 520, 22, "#8C6239", "AT THE TABLE", 'text-anchor="middle" letter-spacing="7"'),
  text(540, 640, 84, "#7A1929", "Barbera", 'text-anchor="middle" font-weight="700"'),
  text(540, 710, 28, "#8C6239", "vs.", 'text-anchor="middle" letter-spacing="4"'),
  text(540, 820, 72, "#7A1929", "Sangiovese", 'text-anchor="middle" font-weight="700"'),
  text(540, 900, 28, "#1C1416", "What to pour at the table.", 'text-anchor="middle"'),
  text(540, 1288, 22, "#8C6239", "Swipe", 'text-anchor="middle" letter-spacing="4"'),
  text(540, 1348, 24, "#8C6239", "cavatale.com", 'text-anchor="middle"'),
]);

function grapeSlide(spec) {
  const lines = [];
  lines.push(
    `<rect x="${PHOTO_LEFT}" y="${PHOTO_TOP}" width="${PHOTO_W}" height="${PHOTO_H}" fill="none" stroke="#8C6239" stroke-opacity="0.55" stroke-width="1.5"/>`
  );
  lines.push(text(72, 250, 16, "#8C6239", spec.where, 'letter-spacing="4"'));
  lines.push(text(72, 328, 58, "#7A1929", spec.name, 'font-weight="700"'));
  lines.push(text(72, 372, 22, "#1C1416", spec.line));
  lines.push(`<line x1="72" y1="400" x2="480" y2="400" stroke="#8C6239" stroke-opacity="0.55" stroke-width="1.25"/>`);
  const blocks = [
    ["SAY THIS", spec.say],
    ["FROM", spec.from],
    ["IN THE GLASS", spec.glass],
    ["AT THE TABLE", spec.table],
    ["THE BOTTLE", spec.bottleName],
  ];
  let y = 456;
  for (const [label, body] of blocks) {
    lines.push(text(72, y, 15, "#8C6239", label, 'letter-spacing="2.5"'));
    const bits = body.split("\n");
    bits.forEach((bit, i) => {
      lines.push(text(72, y + 32 + i * 30, 24, "#1C1416", bit));
    });
    y += 32 + bits.length * 30 + 22;
  }
  lines.push(text(72, 1288, 13, "#8C6239", spec.credit));
  lines.push(text(72, 1348, 22, "#8C6239", "cavatale.com"));
  lines.push(text(500, 1348, 18, "#8C6239", spec.n, 'text-anchor="end"'));
  return slide(lines);
}

const barbera = grapeSlide({
  n: "2 / 4",
  where: "PIEDMONT",
  name: "Barbera",
  line: "Juicy, bright, easy with food.",
  say: "Sour cherry, plum, violet.",
  from: "Northern Italy.\nAsti, Alba, Monferrato.",
  glass: "Low tannin. High acidity.\nDeep color, even so.",
  table: "Pizza, tomato pasta, salumi.",
  bottleName: "Michele Chiarlo\nLe Orme, Barbera d'Asti.",
  credit: "Photo: Yozh, CC BY-SA 4.0",
});

const sangiovese = grapeSlide({
  n: "3 / 4",
  where: "TUSCANY",
  name: "Sangiovese",
  line: "Cherry, herbs, a firmer grip.",
  say: "Sour cherry, plum, dried herbs.",
  from: "Tuscany is its home.\nChianti and Brunello.",
  glass: "Firmer tannin than Barbera.\nHigh acid. It needs sun.",
  table: "Ragù, steak, aged cheese.",
  bottleName: "Felsina Berardenga\nChianti Classico.",
  credit: "Photo: Anna and Michal, CC BY 2.0",
});

function choice(title, items, y0) {
  const lines = [
    text(80, y0, 40, "#7A1929", title, 'font-weight="700"'),
  ];
  items.forEach((item, i) => {
    const y = y0 + 64 + i * 52;
    lines.push(`<circle cx="96" cy="${y - 10}" r="5" fill="#8C6239"/>`);
    lines.push(text(120, y, 28, "#1C1416", item));
  });
  return lines;
}

const choose = slide([
  text(540, 200, 20, "#8C6239", "AT THE TABLE", 'text-anchor="middle" letter-spacing="6"'),
  ...choice("Choose Barbera if", [
    "You want something juicy tonight.",
    "Firm tannins feel harsh.",
    "The meal is pizza, pasta, or salumi.",
  ], 300),
  `<line x1="80" y1="680" x2="1000" y2="680" stroke="#8C6239" stroke-opacity="0.4" stroke-width="1.25"/>`,
  ...choice("Choose Sangiovese if", [
    "You want herbs and a firmer grip.",
    "The meal is ragù, steak, or a long dinner.",
    "You already love Chianti or Brunello.",
  ], 760),
  text(540, 1348, 24, "#8C6239", "cavatale.com", 'text-anchor="middle"'),
  text(980, 1348, 18, "#8C6239", "4 / 4", 'text-anchor="end"'),
]);

const out = path.join(root, "public/instagram");
mkdirSync(out, { recursive: true });

async function framedPhoto(file) {
  const fitted = await sharp(file)
    .rotate()
    .resize({ width: PHOTO_W, height: PHOTO_H, fit: "inside" })
    .toBuffer();
  const meta = await sharp(fitted).metadata();
  const corner = await sharp(file)
    .rotate()
    .extract({ left: 2, top: 2, width: 1, height: 1 })
    .raw()
    .toBuffer();
  const left = Math.round((PHOTO_W - meta.width) / 2);
  const top = Math.round((PHOTO_H - meta.height) / 2);
  return sharp({
    create: {
      width: PHOTO_W,
      height: PHOTO_H,
      channels: 3,
      background: { r: corner[0], g: corner[1], b: corner[2] },
    },
  })
    .composite([{ input: fitted, left, top }])
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function card(svg, file, markSize, markTop, extras = [], markLeft) {
  const sized = await sharp(markPng).resize(markSize, markSize).png().toBuffer();
  const left = markLeft ?? Math.round((W - markSize) / 2);
  await sharp({
    create: { width: W, height: H, channels: 3, background: "#F4EFE6" },
  })
    .composite([
      ...extras,
      { input: sized, left, top: markTop },
      { input: svg, left: 0, top: 0 },
    ])
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(out, file));
}

const assets = "C:\\Users\\brise\\.grok\\agent-host-daemon\\projects\\D-micava\\assets";
const orme = await framedPhoto(`${assets}\\barbera-le-orme.jpg`);
const felsina = await framedPhoto(`${assets}\\felsina.jpg`);

await card(cover, "cavatale-vs-1.jpg", 120, 250);
await card(
  barbera,
  "cavatale-vs-2.jpg",
  64,
  48,
  [{ input: orme, left: PHOTO_LEFT, top: PHOTO_TOP }],
  80
);
await card(
  sangiovese,
  "cavatale-vs-3.jpg",
  64,
  48,
  [{ input: felsina, left: PHOTO_LEFT, top: PHOTO_TOP }],
  72
);
await card(choose, "cavatale-vs-4.jpg", 72, 56);
console.log("wrote carousel");
