import { drawInInk } from "./draw-in-ink.ts";
import type { Artwork } from "./read-artwork.ts";
import { wrapSvg } from "./wrap-svg.ts";

/** Draws the wide logo of the page header. The name is centred by its letter height, which leaves room for the g. */
export function drawLockup({ emblem, wordmark }: Artwork): string {
  const parts =
    `<g transform="translate(165 180) scale(1.055) translate(-512 -445.5)">${emblem}</g>` +
    `<g transform="translate(420 180) scale(2.08) translate(-263 -681)">${wordmark}</g>`;
  return wrapSvg({ width: 1460, height: 360 }, drawInInk("translate(0 0)", parts));
}
