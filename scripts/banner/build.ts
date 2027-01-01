/**
 * Writes the README banner, light and dark, into .github/assets/. Run `node scripts/banner/build.ts` after a change and
 * commit both files. The frame is the same in every repo: 1120 x 330 with two cut corners, a grid that drifts, the logo
 * and a short tagline on the left, and the product's own motion on the right.
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import { drawBanner } from "./draw-banner.ts";
import { PALETTES } from "./palettes.ts";

const folder = join(import.meta.dirname, "../../.github/assets");
for (const [theme, colors] of Object.entries(PALETTES)) {
  writeFileSync(join(folder, `banner-${theme}.svg`), drawBanner(colors));
}
