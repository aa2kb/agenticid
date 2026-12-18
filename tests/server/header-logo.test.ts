import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

it("keeps the full header artwork borderless with contrasting ink", () => {
  const tile = readFileSync("public/agenticid-tile.svg", "utf8");
  const master = readFileSync("public/agenticid.svg", "utf8");
  expect(tile).toContain(master.slice(master.indexOf(">") + 1, master.lastIndexOf("</svg>")).trim());
  expect(tile).not.toMatch(/<rect\b|\bstroke=/);
  expect(tile).toContain(".mark{color:#131a29}");
  expect(tile).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\.mark\{color:#ffffff\}/);
  expect(tile).toContain(".mark path,.mark circle{fill:currentColor}");
});
