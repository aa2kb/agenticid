import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("keeps the full header artwork borderless with contrasting ink", () => {
  const logo = readFileSync("public/agenticid-horizontal.svg", "utf8");
  const master = readFileSync("public/agenticid.svg", "utf8");
  const art = master.slice(master.indexOf(">") + 1, master.lastIndexOf("</svg>")).trim();
  const split = art.indexOf('<g id="wordmark-agent"');
  expect(logo).toContain('viewBox="0 0 1460 360"');
  expect(logo).toContain(art.slice(0, split).trim());
  expect(logo).toContain(art.slice(split));
  expect(logo.indexOf('id="emblem"')).toBeLessThan(logo.indexOf('id="wordmark-agent"'));
  expect(logo).not.toMatch(/<rect\b|\bstroke=|<animate|@keyframes|<script|<image/);
  expect(logo).toContain(".mark{color:#131a29}");
  expect(logo).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\.mark\{color:#ffffff\}/);
  expect(logo).toContain(".mark path,.mark circle{fill:currentColor}");
});
