/**
 * Makes every brand file in public/ from the approved logo, public/agenticid.svg. Run `pnpm run favicon` in backend/
 * after the logo changes and commit the files it writes.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { drawIcon } from "./draw-icon.ts";
import { drawLockup } from "./draw-lockup.ts";
import { drawShareCard } from "./draw-share-card.ts";
import { drawTile } from "./draw-tile.ts";
import { packIco } from "./pack-ico.ts";
import { readArtwork } from "./read-artwork.ts";
import { renderPng } from "./render-png.ts";

const inPublic = (name: string): string => join(import.meta.dirname, "../../public", name);

const TOUCH_ICON = 180;
const SMALL_ICON = 192;
const LARGE_ICON = 512;
const SHARE_CARD = 1200;

const artwork = readArtwork(inPublic("agenticid.svg"));
const icon = drawIcon(artwork.emblem);
writeFileSync(inPublic("agenticid-horizontal.svg"), drawLockup(artwork));
writeFileSync(inPublic("favicon.svg"), icon);
writeFileSync(inPublic("agenticid-tile.svg"), drawTile(artwork.all));

writeFileSync(inPublic("apple-touch-icon.png"), await renderPng(icon, TOUCH_ICON));
writeFileSync(inPublic("icon-192.png"), await renderPng(icon, SMALL_ICON));
writeFileSync(inPublic("icon-512.png"), await renderPng(icon, LARGE_ICON));
writeFileSync(
  inPublic("og/agenticid.png"),
  await renderPng(drawShareCard(artwork.all), SHARE_CARD),
);

const pictures = await Promise.all(
  [16, 32, 48].map(async (size) => ({ size, png: await renderPng(icon, size) })),
);
writeFileSync(inPublic("favicon.ico"), packIco(pictures));
