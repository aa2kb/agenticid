import { existsSync, readFileSync } from "node:fs";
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
  expect(logo).not.toMatch(/<rect\b|\bstroke=/);
  expect(logo).toContain(".mark{color:#131a29}");
  expect(logo).toMatch(/@media \(prefers-color-scheme: dark\)\s*\{\.mark\{color:#ffffff\}/);
  expect(logo).toContain(".mark path,.mark circle{fill:currentColor}");
});

// The deployable app omits GitHub presentation files.
it.skipIf(!existsSync(".github/assets")).each([["light", "#131a29"], ["dark", "#ffffff"]])("uses the static %s logo on GitHub", (mode, ink) => {
  const logo = readFileSync(`.github/assets/identity-${mode}.svg`, "utf8");
  expect(logo).toContain(`.mark{color:${ink}}`);
  expect(logo).toContain('id="emblem"');
  expect(logo).toContain('id="wordmark-agent"');
  expect(logo).not.toMatch(/<rect\b|<animate|@keyframes|<script|<image/);
});
