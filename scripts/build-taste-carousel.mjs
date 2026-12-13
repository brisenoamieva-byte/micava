import sharp from "sharp";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "public/instagram");
const cutouts = "C:\\Users\\brise\\.grok\\agent-host-daemon\\projects\\D-micava\\assets\\taste\\cutouts";
const W = 1080;
const H = 1440;
const serif = "Georgia, 'Times New Roman', serif";
const CREAM = "#F4EFE6";
const WINE = "#7A1929";
const OAK = "#8C6239";
const INK = "#1C1416";
const COLS = [216, 540, 864];
const FOOD_BOX = { w: 272, h: 212, cy: 458 };
const FOOD_AREA = 24000;

const source = await sharp(path.join(root, "public/brand/cavatale-mark.png"))
  .resize(280, 280)
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { data, info } = source;
const seen = new Uint8Array(info.width * info.height);

function isBottle(buf, i) {
  const r = buf[i];
  const g = buf[i + 1];
  const b = buf[i + 2];
  return r > 70 && r < 200 && g < 90 && b < 110 && r > g + 30;
}
const stack = [];
function push(x, y) {
  if (x < 0 || y < 0 || x >= info.width || y >= info.height) return;
  const p = y * info.width + x;
  if (seen[p] || isBottle(data, p * 4)) return;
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

// Wine field gets the inverted mark: cream bottle, red speech bubble.
const inverted = Buffer.from(data);
for (let i = 0; i < inverted.length; i += 4) {
  if (inverted[i + 3] === 0) continue;
  const [r, g, b] = isBottle(inverted, i) ? [244, 239, 230] : [122, 25, 41];
  inverted[i] = r;
  inverted[i + 1] = g;
  inverted[i + 2] = b;
}
const raw = { raw: { width: info.width, height: info.height, channels: 4 } };
const markPng = await sharp(data, raw).png().toBuffer();
const markInvPng = await sharp(inverted, raw).png().toBuffer();

function esc(s) {
  return s
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function text(x, y, size, fill, body, extra = "") {
  return `<text x="${x}" y="${y}" font-family="${serif}" font-size="${size}" fill="${fill}" ${extra}>${body}</text>`;
}

function frame(stroke, opacity) {
  return `<rect x="36" y="28" width="1008" height="1384" fill="none" stroke="${stroke}" stroke-opacity="${opacity}" stroke-width="1.5"/>`;
}

function hex(c) {
  const n = parseInt(c.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function mix(a, b, t) {
  const A = hex(a);
  const B = hex(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}
const shade = (c, t) => (t < 0 ? mix(c, "#000000", -t) : mix(c, "#ffffff", t));

// Local bottle space: centered on x = 0, lip at y = 0, base at y = 300.
const SHAPES = {
  burgundy: {
    r: 47,
    capsule: 72,
    fill: 118,
    highlight: [-31, 198, 84],
    d: "M -15 0 L 15 0 Q 17 0 17 2 L 17 12 Q 17 14 14 14 L 13 14 L 13 86 C 13 128 47 138 47 184 L 47 288 Q 47 300 35 300 L -35 300 Q -47 300 -47 288 L -47 184 C -47 138 -13 128 -13 86 L -13 14 L -14 14 Q -17 14 -17 12 L -17 2 Q -17 0 -15 0 Z",
  },
  bordeaux: {
    r: 44,
    capsule: 78,
    fill: 112,
    highlight: [-29, 172, 104],
    d: "M -15 0 L 15 0 Q 17 0 17 2 L 17 12 Q 17 14 14 14 L 13 14 L 13 104 C 13 128 44 126 44 156 L 44 288 Q 44 300 32 300 L -32 300 Q -44 300 -44 288 L -44 156 C -44 126 -13 128 -13 104 L -13 14 L -14 14 Q -17 14 -17 12 L -17 2 Q -17 0 -15 0 Z",
  },
  flute: {
    r: 36,
    capsule: 64,
    fill: 104,
    highlight: [-23, 206, 76],
    d: "M -13 0 L 13 0 Q 15 0 15 2 L 15 12 Q 15 14 12 14 L 11 14 L 11 70 C 11 130 36 150 36 200 L 36 288 Q 36 300 26 300 L -26 300 Q -36 300 -36 288 L -36 200 C -36 150 -11 130 -11 70 L -11 14 L -12 14 Q -15 14 -15 12 L -15 2 Q -15 0 -13 0 Z",
  },
};

function bottle(id, cx, top, s, spec, look = {}) {
  const { outline = INK, outlineOpacity = 0.22, shadow = INK, shadowOpacity = 0.2, capsule = spec.capsule } = look;
  const sh = SHAPES[spec.shape];
  const glass = mix(spec.color, CREAM, 0.7);
  const span = `gradientUnits="userSpaceOnUse" x1="${-sh.r}" y1="0" x2="${sh.r}" y2="0"`;
  const [hx, hy, hh] = sh.highlight;
  return `
  <defs>
    <linearGradient id="w${id}" ${span}>
      <stop offset="0" stop-color="${shade(spec.color, -0.32)}"/>
      <stop offset="0.3" stop-color="${shade(spec.color, 0.14)}"/>
      <stop offset="0.6" stop-color="${spec.color}"/>
      <stop offset="1" stop-color="${shade(spec.color, -0.4)}"/>
    </linearGradient>
    <linearGradient id="a${id}" ${span}>
      <stop offset="0" stop-color="${shade(glass, -0.12)}"/>
      <stop offset="0.35" stop-color="${shade(glass, 0.3)}"/>
      <stop offset="1" stop-color="${shade(glass, -0.18)}"/>
    </linearGradient>
    <clipPath id="c${id}"><path d="${sh.d}"/></clipPath>
  </defs>
  <g transform="translate(${cx} ${top}) scale(${s})">
    <ellipse cx="0" cy="301" rx="${sh.r + 12}" ry="7" fill="${shadow}" fill-opacity="${shadowOpacity}" filter="url(#soft)"/>
    <path d="${sh.d}" fill="url(#a${id})"/>
    <g clip-path="url(#c${id})">
      <rect x="-60" y="${sh.fill}" width="120" height="200" fill="url(#w${id})"/>
      <rect x="-60" y="0" width="120" height="${sh.capsule}" fill="${capsule}"/>
      <rect x="-60" y="${sh.capsule - 3}" width="120" height="3" fill="#000000" fill-opacity="0.18"/>
      <rect x="${hx}" y="${hy}" width="6" height="${hh}" rx="3" fill="#ffffff" fill-opacity="0.38"/>
      <rect x="-9" y="8" width="3" height="${sh.capsule - 18}" rx="1.5" fill="#ffffff" fill-opacity="0.22"/>
    </g>
    <path d="${sh.d}" fill="none" stroke="${outline}" stroke-opacity="${outlineOpacity}" stroke-width="1.3"/>
  </g>`;
}

function svgDoc(parts) {
  return Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs><filter id="soft" x="-50%" y="-300%" width="200%" height="700%"><feGaussianBlur stdDeviation="4"/></filter></defs>
  ${parts.join("\n")}
</svg>`);
}

async function food(item) {
  let buf = await sharp(path.join(cutouts, item.file)).png().toBuffer();
  if (item.rotate) {
    buf = await sharp(buf).rotate(item.rotate, { background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
    buf = await sharp(buf).trim({ threshold: 1 }).png().toBuffer();
  }
  const px = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let area = 0;
  for (let i = 3; i < px.data.length; i += 4) area += px.data[i] / 255;
  const s = Math.min(
    FOOD_BOX.w / px.info.width,
    FOOD_BOX.h / px.info.height,
    Math.sqrt((FOOD_AREA * (item.mass ?? 1)) / area)
  );
  const w = Math.round(px.info.width * s);
  const h = Math.round(px.info.height * s);
  const img = await sharp(buf).resize(w, h).png().toBuffer();
  const pad = 24;
  const alpha = await sharp(img)
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extractChannel("alpha")
    .blur(10)
    .linear(0.15, 0)
    .png()
    .toBuffer();
  const shadow = await sharp({
    create: { width: w + pad * 2, height: h + pad * 2, channels: 3, background: INK },
  })
    .joinChannel(alpha)
    .png()
    .toBuffer();
  return { w, h, img, shadow, pad };
}

function chapter(label, y) {
  const half = Math.round((label.length * 14.2) / 2);
  return [
    `<line x1="150" y1="${y - 5}" x2="${540 - half - 28}" y2="${y - 5}" stroke="${OAK}" stroke-opacity="0.5" stroke-width="1.25"/>`,
    `<line x1="${540 + half + 28}" y1="${y - 5}" x2="930" y2="${y - 5}" stroke="${OAK}" stroke-opacity="0.5" stroke-width="1.25"/>`,
    text(540, y, 15, OAK, esc(label), 'text-anchor="middle" letter-spacing="4"'),
  ];
}

async function contentSlide(spec, file) {
  const foods = await Promise.all(spec.foods.map(food));
  const parts = [
    frame(OAK, 0.4),
    text(540, 166, 18, OAK, "AT THE TABLE", 'text-anchor="middle" letter-spacing="6"'),
    text(540, 250, 52, INK, "If this is what you want", 'text-anchor="middle"'),
    text(540, 312, 52, WINE, "in the glass", 'text-anchor="middle" font-style="italic"'),
    ...chapter(spec.chapter, 694),
    text(540, 778, 52, INK, `Pour <tspan font-style="italic" fill="${WINE}">one of these</tspan>`, 'text-anchor="middle"'),
    text(540, 1298, 13, OAK, esc(spec.credit), 'text-anchor="middle"'),
    text(540, 1350, 22, OAK, "cavatale.com", 'text-anchor="middle"'),
    text(996, 1350, 18, OAK, spec.n, 'text-anchor="end"'),
  ];
  spec.foods.forEach((f, i) => {
    parts.push(text(COLS[i], 614, 27, INK, esc(f.label), 'text-anchor="middle" font-style="italic"'));
  });
  spec.wines.forEach((wine, i) => {
    parts.push(bottle(`${file}-${i}`, COLS[i], 838, 0.96, { ...wine, capsule: spec.capsule }));
    parts.push(
      text(COLS[i], 1180, wine.name.length > 14 ? 27 : 30, WINE, esc(wine.name), 'text-anchor="middle" font-weight="700"')
    );
    parts.push(text(COLS[i], 1212, 14, OAK, esc(wine.from.toUpperCase()), 'text-anchor="middle" letter-spacing="2.5"'));
  });

  const mark = await sharp(markPng).resize(76, 76).png().toBuffer();
  const layers = [];
  foods.forEach((f, i) => {
    const left = Math.round(COLS[i] - f.w / 2);
    const top = Math.round(FOOD_BOX.cy - f.h / 2);
    layers.push({ input: f.shadow, left: left - f.pad, top: top - f.pad + 8 });
    layers.push({ input: f.img, left, top });
  });
  await sharp({ create: { width: W, height: H, channels: 3, background: CREAM } })
    .composite([...layers, { input: mark, left: 502, top: 50 }, { input: svgDoc(parts), left: 0, top: 0 }])
    .jpeg({ quality: 90, mozjpeg: true })
    .toFile(path.join(outDir, file));
}

async function coverSlide(file) {
  const preview = [
    { label: "GOLDEN", shape: "burgundy", color: "#D8B24C" },
    { label: "SPICED", shape: "bordeaux", color: "#4E1020" },
    { label: "FLORAL", shape: "burgundy", color: "#E8A7A1" },
    { label: "SALINE", shape: "flute", color: "#DCDF9E" },
  ];
  const parts = [
    frame(CREAM, 0.28),
    text(540, 392, 18, CREAM, "AT THE TABLE", 'text-anchor="middle" letter-spacing="7" fill-opacity="0.72"'),
    text(540, 548, 44, CREAM, "Welcome to", 'text-anchor="middle" font-style="italic" fill-opacity="0.88"'),
    text(540, 676, 128, CREAM, "Cavatale", 'text-anchor="middle" font-weight="700"'),
    text(540, 782, 40, CREAM, "What to pour when", 'text-anchor="middle" fill-opacity="0.92"'),
    text(540, 836, 40, CREAM, "you know the taste.", 'text-anchor="middle" fill-opacity="0.92"'),
    text(512, 1268, 28, CREAM, "Swipe.", 'text-anchor="middle" font-style="italic" fill-opacity="0.85"'),
    `<path d="M 564 1259 H 604 M 595 1253 L 604 1259 L 595 1265" fill="none" stroke="${CREAM}" stroke-opacity="0.8" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`,
    text(540, 1350, 22, CREAM, "cavatale.com", 'text-anchor="middle" fill-opacity="0.7"'),
    text(996, 1350, 18, CREAM, "1 / 5", 'text-anchor="end" fill-opacity="0.6"'),
  ];
  preview.forEach((b, i) => {
    const cx = 345 + i * 130;
    parts.push(
      bottle(`cover-${i}`, cx, 935, 0.55, b, {
        outline: CREAM,
        outlineOpacity: 0.55,
        shadow: "#000000",
        shadowOpacity: 0.3,
        capsule: CREAM,
      })
    );
    parts.push(text(cx, 1140, 13, CREAM, b.label, 'text-anchor="middle" letter-spacing="3" fill-opacity="0.66"'));
  });
  const mark = await sharp(markInvPng).resize(120, 120).png().toBuffer();
  await sharp({ create: { width: W, height: H, channels: 3, background: WINE } })
    .composite([{ input: mark, left: 480, top: 214 }, { input: svgDoc(parts), left: 0, top: 0 }])
    .jpeg({ quality: 92, mozjpeg: true })
    .toFile(path.join(outDir, file));
}

const slides = [
  {
    file: "cavatale-taste-2.jpg",
    n: "2 / 5",
    chapter: "ROUND & GOLDEN",
    capsule: WINE,
    foods: [
      { file: "pineapple.png", label: "Pineapple" },
      { file: "honey_jars.png", label: "Honey", mass: 1.05 },
      { file: "almond.png", label: "Almond" },
    ],
    wines: [
      { name: "Chardonnay", from: "Burgundy · California", shape: "burgundy", color: "#D8B24C" },
      { name: "Chenin Blanc", from: "Loire · South Africa", shape: "burgundy", color: "#E3C66E" },
      { name: "Marsanne", from: "Northern Rhône", shape: "burgundy", color: "#CDA040" },
    ],
    credit: "Photos: pineapple, public domain · honey, Akarlovic, CC BY-SA 3.0 · almonds, Mullookkaaran, CC BY-SA 3.0",
  },
  {
    file: "cavatale-taste-3.jpg",
    n: "3 / 5",
    chapter: "DARK & SPICED",
    capsule: INK,
    foods: [
      { file: "vanilla.png", label: "Vanilla", rotate: 50 },
      { file: "blackcurrant.png", label: "Blackcurrant" },
      { file: "spices.png", label: "Spices" },
    ],
    wines: [
      { name: "Cabernet Sauvignon", from: "Bordeaux · Napa", shape: "bordeaux", color: "#4E1020" },
      { name: "Tempranillo", from: "Rioja · Ribera del Duero", shape: "bordeaux", color: "#6A1A2A" },
      { name: "Nero d'Avola", from: "Sicily", shape: "bordeaux", color: "#5A1424" },
    ],
    credit: "Photos: vanilla, B.navez, CC BY-SA 3.0 · blackcurrants, Aconcagua, CC BY-SA 3.0 · spices, Friedrich Haag, CC BY-SA 4.0",
  },
  {
    file: "cavatale-taste-4.jpg",
    n: "4 / 5",
    chapter: "LIGHT & FLORAL",
    capsule: WINE,
    foods: [
      { file: "cranberry.png", label: "Cranberries" },
      { file: "rose_pink.png", label: "Rose petal", mass: 0.95 },
      { file: "whitepepper.png", label: "White pepper" },
    ],
    wines: [
      { name: "Schiava", from: "Alto Adige", shape: "flute", color: "#B5475A" },
      { name: "Blaufränkisch", from: "Austria · Hungary", shape: "burgundy", color: "#8E2A45" },
      { name: "Cinsault", from: "Provence · Languedoc", shape: "burgundy", color: "#EDB2A6" },
    ],
    credit: "Photos: cranberries, Bobolo94, CC BY-SA 3.0 · rose petal, rawpixel, CC0 · white pepper, Miansari66, public domain",
  },
  {
    file: "cavatale-taste-5.jpg",
    n: "5 / 5",
    chapter: "FRESH & SALINE",
    capsule: OAK,
    foods: [
      { file: "apple.png", label: "Green apple", mass: 0.95 },
      { file: "zest_lime.png", label: "Citrus zest" },
      { file: "oyster.png", label: "Saline freshness", mass: 1.1 },
    ],
    wines: [
      { name: "Muscadet", from: "Western Loire", shape: "burgundy", color: "#E3E0A2" },
      { name: "Vermentino", from: "Sardinia · Liguria", shape: "bordeaux", color: "#E8D98A" },
      { name: "Txakoli", from: "Basque Country", shape: "flute", color: "#D9E2A0" },
    ],
    credit: "Photos: apple, Dmitry Makeev, CC BY-SA 4.0 · lime peel, Lionel Allorge, CC BY-SA 3.0 · oyster, Pelagic, CC BY-SA 4.0",
  },
];

mkdirSync(outDir, { recursive: true });
await coverSlide("cavatale-taste-1.jpg");
for (const spec of slides) await contentSlide(spec, spec.file);
console.log("wrote cavatale-taste-1.jpg … cavatale-taste-5.jpg");
