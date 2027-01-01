import { MONO_FONT } from "./mono-font.ts";
import type { Palette } from "./palettes.ts";

/** Where the text starts, right of the dot. */
const TEXT_INDENT = 42;

/** One card of the motion: where it is, and its two lines of text. */
export type Card = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly label: string;
  readonly detail: string;
};

/** Draws a card: a dot, a name and what it holds. */
export function drawCard({ x, y, width, label, detail }: Card, colors: Palette): string {
  return (
    `<rect x="${x}" y="${y}" width="${width}" height="64" rx="8" fill="${colors.bg}" stroke="${colors.line}" stroke-width="1.5"/>` +
    `<circle cx="${x + 24}" cy="${y + 32}" r="5" fill="${colors.accent}"/>` +
    `<text x="${x + TEXT_INDENT}" y="${y + 30}" font-family="${MONO_FONT}" font-size="15" font-weight="600" fill="${colors.ink}">${label}</text>` +
    `<text x="${x + TEXT_INDENT}" y="${y + 48}" font-family="${MONO_FONT}" font-size="12" fill="${colors.tag}">${detail}</text>`
  );
}
