import type { Palette } from "./palettes.ts";
import { HEIGHT, WIDTH } from "./size.ts";

const CUT = 40;

/** Draws the parts the banner refers to: the grid, the wash over it and the frame with two cut corners. */
export function drawDefs(colors: Palette): string {
  return `<defs>
 <pattern id="mesh" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" stroke="${colors.mesh}" stroke-width="1.2" fill="none"/></pattern>
 <linearGradient id="wash"><stop stop-color="${colors.bg}"/><stop offset="1" stop-color="${colors.bg}" stop-opacity=".15"/></linearGradient>
 <clipPath id="frame"><path d="M${CUT} 0H${WIDTH}V${HEIGHT - CUT}L${WIDTH - CUT} ${HEIGHT}H0V${CUT}Z"/></clipPath>
</defs>`;
}
