import { wrapSvg } from "./wrap-svg.ts";

/** Draws the app icon: the emblem on a white tile with round corners. */
export function drawIcon(emblem: string): string {
  return wrapSvg(
    { width: 352, height: 352 },
    `<rect width="352" height="352" rx="48" fill="white"/><g transform="translate(-336 -269)">${emblem}</g>`,
  );
}
