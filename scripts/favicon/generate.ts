/**
 * Writes all favicon files into public/. Run: pnpm run favicon
 * Outputs: favicon.svg, favicon.ico (16/32/48), apple-touch-icon.png (180),
 * icon-192.png, icon-512.png, site.webmanifest.
 */
import { writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { buildIco } from "./build-ico.ts";
import { faviconSvg } from "./icon-svg.ts";

const PUBLIC_DIR = path.resolve(import.meta.dirname, "../../public");

async function renderPng(size: number): Promise<Uint8Array> {
  const buffer = await sharp(Buffer.from(faviconSvg(size))).resize(size, size).flatten({ background: "#ffffff" }).png().toBuffer();
  return new Uint8Array(buffer);
}

function manifest() {
  return JSON.stringify(
    {
      name: "AgenticID",
      short_name: "AgenticID",
      icons: [
        { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
        { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      ],
      theme_color: "#0a0a0a",
      background_color: "#ffffff",
      display: "standalone",
    },
    null,
    2,
  );
}

async function main() {
  const write = (name: string, data: string | Uint8Array) => writeFile(path.join(PUBLIC_DIR, name), data);
  const icoSizes = [16, 32, 48];
  const icoImages = await Promise.all(icoSizes.map(async (size) => ({ size, png: await renderPng(size) })));
  await Promise.all([
    write("favicon.svg", faviconSvg()),
    write("favicon.ico", buildIco(icoImages)),
    write("apple-touch-icon.png", await renderPng(180)),
    write("icon-192.png", await renderPng(192)),
    write("icon-512.png", await renderPng(512)),
    write("site.webmanifest", manifest() + "\n"),
  ]);
  console.log("Favicons written to public/");
}

await main();
