import logo from "./logo.json" with { type: "json" };
import type { Palette } from "./palettes.ts";

const WORD_HEIGHT = 46;

/** Draws the logo mark with the product's name beside it. */
export function drawLogo({ ink }: Palette): string {
  const { mark, wordmark } = logo;
  const width = Math.round(wordmark.ratio * WORD_HEIGHT);
  const top = 128 - WORD_HEIGHT / 2 + 4;
  return `<g class="mark"><svg x="52" y="66" width="124" height="124" viewBox="${mark.viewBox}"><path fill="${ink}" fill-rule="evenodd" d="${mark.path}"/></svg></g>
<g class="word"><svg x="194" y="${top}" width="${width}" height="${WORD_HEIGHT}" viewBox="${wordmark.viewBox}"><path fill="${ink}" fill-rule="evenodd" d="${wordmark.path}"/></svg></g>`;
}
