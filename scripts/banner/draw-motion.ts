import type { Card } from "./draw-card.ts";
import { drawCard } from "./draw-card.ts";
import type { Line } from "./draw-line.ts";
import { drawLine } from "./draw-line.ts";
import type { Palette } from "./palettes.ts";

const lines: readonly Line[] = [
  { path: "M780 80H880", motion: "send" },
  { path: "M880 104H780", motion: "reply" },
  { path: "M640 124V200", motion: "share" },
  { path: "M990 124V200", motion: "invite" },
];

const cards: readonly Card[] = [
  { x: 560, y: 60, width: 220, label: "ada", detail: "own inbox" },
  { x: 880, y: 60, width: 220, label: "bob", detail: "own inbox" },
  { x: 560, y: 200, width: 160, label: "files", detail: "shared drive" },
  { x: 740, y: 200, width: 160, label: "tasks", detail: "assigned" },
  { x: 920, y: 200, width: 160, label: "calendar", detail: "invites" },
];

/** Draws what the product does, inside x 540 to 1100 and y 30 to 300: two agents, their mail and what they share. */
export function drawMotion(colors: Palette): string {
  return [
    ...lines.map((line) => drawLine(line, colors)),
    ...cards.map((card) => drawCard(card, colors)),
  ].join("");
}
