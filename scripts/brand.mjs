// Run from the checkout with pnpm run favicon. All artwork comes from the approved master.
import assert from "node:assert/strict";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

const master = readFileSync("public/agenticid.svg", "utf8");
assert.match(master, /viewBox="262 282 500 460"/);
assert.doesNotMatch(master, /<!|<\?|href|data:|\bon\w+\s*=|url\((?!#)/i);
for (const [,tag] of master.matchAll(/<\/?([\w:-]+)/g)) {
  assert.ok(["svg","defs","g","path","circle","linearGradient","stop"].includes(tag));
}
const art = master.slice(master.indexOf(">") + 1, master.lastIndexOf("</svg>")).trim();
const boundary = art.indexOf('<g id="wordmark-agent"');
assert.ok(boundary > 0 && art.includes('id="wordmark-id"'));
const emblem = art.slice(0, boundary).trim();
const svg = (width, height, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}</svg>\n`;
const icon = svg(352, 352, `<rect width="352" height="352" rx="48" fill="white"/><g transform="translate(-336 -269)">${emblem}</g>`);
// Keep the original geometry and apply one foreground ink to the header only.
// An SVG image follows its embedding element's color-scheme, including site overrides.
const ink = { light: "#131a29", dark: "#ffffff" };
const adaptiveInk = `.mark{color:${ink.light}}@media (prefers-color-scheme: dark){.mark{color:${ink.dark}}}`;
const header = (style, transform, artwork) =>
  `<style>${style}.mark path,.mark circle{fill:currentColor}</style>` +
  `<g transform="${transform}">${artwork}</g>`;
const tile = svg(560, 520, `<g class="mark">${header(
  adaptiveInk, "translate(-232 -252)", art,
)}</g>`);
// Keep the original paths. Center the wordmark by its letter height, allowing for the g descender.
const horizontal =
  `<g transform="translate(165 180) scale(1.055) translate(-512 -445.5)">${emblem}</g>` +
  `<g transform="translate(420 180) scale(2.08) translate(-263 -681)">${art.slice(boundary)}</g>`;
const lockup = svg(1460, 360, `<g class="mark">${header(adaptiveInk, "translate(0 0)", horizontal)}</g>`);
writeFileSync("public/agenticid-horizontal.svg", lockup);
writeFileSync("public/favicon.svg", icon);
writeFileSync("public/agenticid-tile.svg", tile);

const raster = (source, width) => sharp(Buffer.from(source), { density: 144 }).resize(width).flatten({background:"white"}).png().toBuffer();
for (const size of [180,192,512]) {
  writeFileSync(size === 180 ? "public/apple-touch-icon.png" : `public/icon-${size}.png`, await raster(icon, size));
}

// ICO directory followed by each PNG payload in directory order.
const sizes = [16,32,48];
const directory = Buffer.alloc(6 + sizes.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(sizes.length, 4);
const parts = [directory];
let cursor = directory.length;
for (const [i, size] of sizes.entries()) {
  const png = await raster(icon, size);
  const at = 6 + i * 16;
  directory[at] = directory[at + 1] = size;
  directory.writeUInt16LE(1, at + 4);
  directory.writeUInt16LE(32, at + 6);
  directory.writeUInt32LE(png.length, at + 8);
  directory.writeUInt32LE(cursor, at + 12);
  parts.push(png);
  cursor += png.length;
}
writeFileSync("public/favicon.ico", Buffer.concat(parts));

const card = svg(1200, 630, `<rect width="1200" height="630" fill="white"/>
<g transform="translate(-160 -150) scale(.9)">${art}</g>
<g fill="#131a29" font-family="Arial, sans-serif" font-weight="bold" font-size="62">
<text x="590" y="258">A work identity</text>
<text x="590" y="344">for every AI agent</text></g>
<text x="592" y="414" fill="#323c56" font-family="Arial, sans-serif" font-size="20">Email, files, calendar, tasks and databases, on one login.</text>
<rect y="616" width="1200" height="14" fill="#13a3e1"/>`);
writeFileSync("public/og/agenticid.png", await raster(card, 1200));

// The assembled app excludes repository presentation files.
for (const mode of ["light","dark"]) {
  const path = `.github/assets/identity-${mode}.svg`;
  if (!existsSync(path)) continue;
  const banner = readFileSync(path, "utf8");
  const start = banner.indexOf('<g class="mark">');
  const end = banner.indexOf('<g fill="none"><path d="M676', start);
  assert.ok(start > 0 && end > start);
  const logo = `<g class="mark">${header(
    `.mark{color:${ink[mode]}}`,
    "translate(38 132) scale(.29)", horizontal,
  )}</g>\n`;
  writeFileSync(path, banner.slice(0,start) + logo + banner.slice(end));
}
