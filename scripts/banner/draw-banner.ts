import { drawDefs } from "./draw-defs.ts";
import { drawLogo } from "./draw-logo.ts";
import { drawMotion } from "./draw-motion.ts";
import { MONO_FONT } from "./mono-font.ts";
import { MOTION_STYLE } from "./motion-style.ts";
import type { Palette } from "./palettes.ts";
import { HEIGHT, WIDTH } from "./size.ts";

const NAME = "AgenticID";
const DESCRIPTION =
  "Two agents with their own inboxes exchange email, with files and calendar alongside.";
/** How much wider and higher the grid is than the banner, so its edge never shows while it drifts. */
const GRID_MARGIN = 96;
const TAGLINE = "MAIL / SHARE / SCHEDULE";

const drawGround = ({ bg, meshOpacity }: Palette): string =>
  `<rect width="${WIDTH}" height="${HEIGHT}" fill="${bg}"/>` +
  `<rect class="mesh" x="-64" y="-64" width="${WIDTH + GRID_MARGIN}" height="${HEIGHT + GRID_MARGIN}" fill="url(#mesh)" opacity="${meshOpacity}"/>` +
  `<rect width="${WIDTH}" height="${HEIGHT}" fill="url(#wash)"/>`;

/** Draws the README banner in the given colours as one SVG without scripts, fonts or outside images. */
export function drawBanner(colors: Palette): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}" width="${WIDTH}" height="${HEIGHT}" role="img" aria-labelledby="title desc">
<title id="title">${NAME}</title><desc id="desc">${DESCRIPTION}</desc>
${drawDefs(colors)}
${MOTION_STYLE}
<g clip-path="url(#frame)">
${drawGround(colors)}
${drawLogo(colors)}
<text class="tag" x="58" y="250" font-family="${MONO_FONT}" font-size="22" letter-spacing="3" fill="${colors.tag}">${TAGLINE}</text>
${drawMotion(colors)}
</g>
</svg>
`;
}
