import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { HEADER_HTML, HEADER_JS } from "../../docs-site/shared/site-header.mjs";

// On phones the API reference page has two menu buttons: ours (the site links) and Scalar's (the list of operations).
// They must not both be announced "Open menu" (issue #171).
describe("developer docs: the two phone menus have different names", () => {
  it("names the site menu button 'Site menu', visibly, and not 'Open menu'", () => {
    const button = HEADER_HTML.match(/<button class="agid-burger"[\s\S]*?<\/button>/)?.[0] ?? "";
    expect(button).toContain('<span class="agid-burger-label">Site menu</span>');
    expect(button).not.toMatch(/aria-label|Open menu/i);
    expect(button).toContain('aria-controls="agid-menu"');
    expect(HEADER_HTML).toContain('<nav class="agid-menu" id="agid-menu" aria-label="Site menu"');
    expect(HEADER_JS).not.toMatch(/Open menu|Close menu/i);
  });

  it("renames Scalar's own button 'API navigation' (and 'Close API navigation' once open) in the API page script", () => {
    const build = readFileSync("scripts/docs/build.mjs", "utf8");
    expect(build).toContain('"Open Menu": "API navigation"');
    expect(build).toContain('"Close Menu": "Close API navigation"');
  });
});
