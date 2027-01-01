import { drawInInk } from "./draw-in-ink.ts";
import { wrapSvg } from "./wrap-svg.ts";

/** Draws the full logo, with the name under the emblem. */
export function drawTile(artwork: string): string {
  return wrapSvg({ width: 560, height: 520 }, drawInInk("translate(-232 -252)", artwork));
}
