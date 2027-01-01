import type { Palette } from "./palettes.ts";

/** One connection of the motion: its path, and the class that times the dot moving along it. */
export type Line = {
  readonly path: string;
  readonly motion: string;
};

/** Draws a dotted connection with a dot that moves along it. */
export function drawLine({ path, motion }: Line, colors: Palette): string {
  return (
    `<path d="${path}" stroke="${colors.line}" stroke-width="2" fill="none" stroke-dasharray="3 7" stroke-linecap="round"/>` +
    `<path class="${motion}" d="${path}" pathLength="100" stroke="${colors.accent}" stroke-width="7" stroke-linecap="round" stroke-dasharray="4 96" fill="none"/>`
  );
}
