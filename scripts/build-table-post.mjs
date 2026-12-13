import sharp from "sharp";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const photoPath =
  "C:\\Users\\brise\\.grok\\agent-host-daemon\\projects\\D-micava\\assets\\cavatale-table-scene.jpg";
const W = 1080;
const H = 1440;

const source = await sharp(path.join(root, "public/brand/cavatale-mark.png"))
  .resize(240, 240)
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
  data[i + 3] = 0;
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
  .resize(78, 78)
  .png()
  .toBuffer();

const serif = "Georgia, 'Times New Roman', serif";
const svg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <text x="540" y="148" text-anchor="middle" font-family="${serif}" font-size="22" letter-spacing="7" fill="#7A1929">CAVATALE</text>
  <text x="540" y="430" text-anchor="middle" font-family="${serif}" font-size="46" fill="#7A1929">Today I learned what to say</text>
  <text x="540" y="492" text-anchor="middle" font-family="${serif}" font-size="46" fill="#7A1929">about the wine</text>
  <text x="540" y="760" text-anchor="middle" font-family="${serif}" font-size="34" fill="#1C1416">so, I said it</text>
  <path transform="translate(522 782) scale(1.15)" fill="#7A1929" d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
</svg>`);

const photo = await sharp(photoPath)
  .resize(W, H, { fit: "cover", position: "centre" })
  .jpeg()
  .toBuffer();

await sharp(photo)
  .composite([
    { input: mark, left: Math.round((W - 78) / 2), top: 36 },
    { input: svg, left: 0, top: 0 },
  ])
  .jpeg({ quality: 90, mozjpeg: true })
  .toFile(path.join(root, "public/instagram/cavatale-table.jpg"));

console.log("wrote public/instagram/cavatale-table.jpg");
