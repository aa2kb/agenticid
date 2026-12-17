import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * Favicon: the logo icon on a solid white square. It is still the sparkle stand-in (a Pikaicon, installed with
 * `pnpm run ui:add pikaicons/sparkle-ai-01`) because the brand mark awaits the owner's approval.
 */
export const ICON_COLOR = "#2563eb";
export const LOGO_ICON_FILE = path.resolve(import.meta.dirname, "../../src/components/icons/sparkle-ai-01.tsx");

/** Pulls the `d` path data out of a Pikaicons component file written by `pnpm exec pikaicons add`. */
export function iconPathData(source: string): string[] {
  const paths = [...source.matchAll(/<path[^>]*\sd="([^"]+)"/g)].map((m) => m[1]);
  if (paths.length === 0) throw new Error("No <path d=…> found in the icon component");
  return paths;
}

/** Returns the favicon SVG. `size` only sets width/height; the artwork is vector (24px icon scaled ×16). */
export function faviconSvg(size = 512, source = readFileSync(LOGO_ICON_FILE, "utf8")): string {
  const paths = iconPathData(source)
    .map((d) => `    <path d="${d}"/>`)
    .join("\n");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#ffffff"/>
  <g transform="translate(64 64) scale(16)" fill="none" stroke="${ICON_COLOR}" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round">
${paths}
  </g>
</svg>
`;
}
