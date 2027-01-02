/** The red, green and blue parts of `#rrggbb` and how much each adds to the brightness people see (WCAG 2). */
const CHANNELS = [
  { start: 1, weight: 0.2126 },
  { start: 3, weight: 0.7152 },
  { start: 5, weight: 0.0722 },
] as const;
/** How sRGB stores light: a straight line for the darkest values, a curve above them. */
const SRGB = { linearUntil: 0.04045, slope: 12.92, offset: 0.055, scale: 1.055, exponent: 2.4 };
/** Light that every screen reflects, added to both colours. */
const FLARE = 0.05;
const HEX = 16;
const FULL = 255;

function linearLight(stored: number): number {
  if (stored <= SRGB.linearUntil) return stored / SRGB.slope;
  return ((stored + SRGB.offset) / SRGB.scale) ** SRGB.exponent;
}

function luminance(color: string): number {
  let total = 0;
  for (const { start, weight } of CHANNELS) {
    const stored = Number.parseInt(color.slice(start, start + 2), HEX) / FULL;
    total += weight * linearLight(stored);
  }
  return total;
}

/** The WCAG contrast between two `#rrggbb` colours, from 1 (the same) to 21 (black on white). */
export function contrastRatio(first: string, second: string): number {
  const lights = [luminance(first), luminance(second)];
  return (Math.max(...lights) + FLARE) / (Math.min(...lights) + FLARE);
}
