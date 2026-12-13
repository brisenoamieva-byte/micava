import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const bg = { r: 0xf4, g: 0xef, b: 0xe6 };
const W = 1080;
const H = 1440;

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
  const i = p * 4;
  data[i] = bg.r;
  data[i + 1] = bg.g;
  data[i + 2] = bg.b;
  data[i + 3] = 255;
  const x = p % info.width;
  const y = Math.floor(p / info.width);
  push(x + 1, y);
  push(x - 1, y);
  push(x, y + 1);
  push(x, y - 1);
}
const mark = await sharp(data, {
  raw: { width: info.width, height: info.height, channels: 4 },
})
  .png()
  .toBuffer();

const sections = [
  {
    title: "ROSÉ",
    rows: [
      [
        ["Côtes de Provence", "Strawberry · Citrus · Herbs", "#F6D0C2"],
        ["Pinot Grigio Rosé", "Citrus · Peach · Strawberry", "#E7B5AC"],
        ["Navarra Rosado", "Strawberry · Raspberry · Cherry", "#E48996"],
      ],
      [
        ["Pink Moscato", "Sweet · Peach · Orange blossom", "#F2B9C8"],
        ["Tavel", "Cherry · Red berries · Spice", "#C45466"],
        ["White Zinfandel", "Sweet · Strawberry · Melon", "#E9A8B6"],
      ],
    ],
  },
  {
    title: "RED  ·  THE CLASSICS",
    rows: [
      [
        ["Gamay", "Cherry · Raspberry · Violet", "#A33D55"],
        ["Sangiovese", "Sour cherry · Plum · Dried herbs", "#8C2C40"],
        ["Pinot Noir", "Cherry · Strawberry · Earth", "#A44A58"],
      ],
      [
        ["Cabernet Franc", "Raspberry · Plum · Bell pepper", "#7A2436"],
        ["Merlot", "Plum · Blackberry · Chocolate", "#6A1C32"],
        ["Tempranillo", "Cherry · Plum · Leather", "#7C3140"],
      ],
    ],
  },
  {
    title: "RED  ·  MORE TO DISCOVER",
    rows: [
      [
        ["Garnacha / Grenache", "Strawberry · Cherry · Spice", "#8E3344"],
        ["Malbec", "Plum · Blackberry · Violet", "#4A1528"],
        ["Nebbiolo", "Cherry · Rose · Tar", "#C47B68"],
      ],
      [
        ["Cabernet Sauvignon", "Blackcurrant · Blackberry · Cedar", "#3C1220"],
        ["Syrah / Shiraz", "Blackberry · Black pepper · Violet", "#2A0E18"],
        ["Zinfandel / Primitivo", "Blackberry · Raspberry · Spice", "#5C1830"],
      ],
    ],
  },
];

function glass(cx, top, fill) {
  const stroke = "#3d3034";
  return `
    <g transform="translate(${cx} ${top})" stroke="${stroke}" stroke-width="2.2" fill="none" stroke-linejoin="round" stroke-linecap="round">
      <path d="M-30 12 C-33 42 -18 58 0 60 C18 58 33 42 30 12" fill="${fill}"/>
      <ellipse cx="0" cy="12" rx="30" ry="7" fill="${fill}"/>
      <path d="M-30 12 C-33 42 -18 58 0 60 C18 58 33 42 30 12"/>
      <ellipse cx="0" cy="12" rx="30" ry="7"/>
      <path d="M-18 16 C-20 34 -12 46 -4 48" stroke="#fffaf4" stroke-width="2.4" opacity="0.55"/>
      <line x1="0" y1="60" x2="0" y2="78"/>
      <ellipse cx="0" cy="80" rx="20" ry="3.4"/>
    </g>`;
}

const serif = "Georgia, 'Times New Roman', serif";
const cols = [180, 540, 900];
let y = 236;
const parts = [];

parts.push(`<rect x="36" y="28" width="1008" height="1384" fill="none" stroke="#8C6239" stroke-opacity="0.45" stroke-width="1.5"/>`);
parts.push(`<text x="540" y="168" text-anchor="middle" font-family="${serif}" font-size="22" letter-spacing="7" fill="#8C6239">AT THE TABLE</text>`);
parts.push(`<text x="540" y="214" text-anchor="middle" font-family="${serif}" font-size="52" font-weight="700" fill="#7A1929">Wine guide</text>`);

for (const section of sections) {
  y += 4;
  parts.push(`<line x1="120" y1="${y - 6}" x2="330" y2="${y - 6}" stroke="#8C6239" stroke-opacity="0.55" stroke-width="1.25"/>`);
  parts.push(`<line x1="750" y1="${y - 6}" x2="960" y2="${y - 6}" stroke="#8C6239" stroke-opacity="0.55" stroke-width="1.25"/>`);
  parts.push(`<text x="540" y="${y + 8}" text-anchor="middle" font-family="${serif}" font-size="20" letter-spacing="3.2" fill="#7A1929">${section.title}</text>`);
  y += 22;
  for (const row of section.rows) {
    row.forEach((wine, i) => {
      const [name, notes, fill] = wine;
      parts.push(glass(cols[i], y, fill));
      const nameSize = name.length > 18 ? 20 : 23;
      parts.push(`<text x="${cols[i]}" y="${y + 108}" text-anchor="middle" font-family="${serif}" font-size="${nameSize}" font-weight="700" fill="#7A1929">${name}</text>`);
      parts.push(`<text x="${cols[i]}" y="${y + 132}" text-anchor="middle" font-family="${serif}" font-size="16" fill="#3d3034">${notes}</text>`);
    });
    y += 158;
  }
}

parts.push(`<text x="540" y="1348" text-anchor="middle" font-family="${serif}" font-size="16" fill="#3d3034">Typical impressions, not ingredients. Place, producer and age change the glass.</text>`);
parts.push(`<text x="540" y="1382" text-anchor="middle" font-family="${serif}" font-size="22" fill="#8C6239">cavatale.com</text>`);

const svg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  ${parts.join("\n")}
</svg>`);

const sized = await sharp(mark).resize(96, 96).png().toBuffer();
mkdirSync(path.join(root, "public/instagram"), { recursive: true });
await sharp({
  create: { width: W, height: H, channels: 3, background: "#F4EFE6" },
})
  .composite([
    { input: sized, left: Math.round((W - 96) / 2), top: 44 },
    { input: svg, left: 0, top: 0 },
  ])
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(path.join(root, "public/instagram/cavatale-wine-guide.jpg"));

console.log("wrote public/instagram/cavatale-wine-guide.jpg", "content ends near", y);
