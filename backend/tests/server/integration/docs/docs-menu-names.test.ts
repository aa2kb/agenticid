import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { HEADER_HTML, HEADER_JS } from "../../../../../docs/shared/site-header";

// On phones the API reference page has two menu buttons: ours (the site links) and Scalar's (the list of operations).
// They must not both be announced "Open menu" (issue #171).
describe("developer docs: the two phone menus have different names", () => {
  it("names the site menu button 'Site menu', visibly, and not 'Open menu'", () => {
    const button = /<button class="agid-burger"[\s\S]*?<\/button>/.exec(HEADER_HTML)?.[0] ?? "";
    expect(button).toContain('<span class="agid-burger-label">Site menu</span>');
    expect(button).not.toMatch(/aria-label|Open menu/i);
    expect(button).toContain('aria-controls="agid-menu"');
    expect(HEADER_HTML).toContain('<nav class="agid-menu" id="agid-menu" aria-label="Site menu"');
    expect(HEADER_JS).not.toMatch(/Open menu|Close menu/i);
  });

  it("renames Scalar's own button 'API navigation' (and 'Close API navigation' once open) in the API page script", () => {
    const build = readFileSync("../scripts/docs/api-reference/init-script.ts", "utf8");
    expect(build).toContain('"Open Menu": "API navigation"');
    expect(build).toContain('"Close Menu": "Close API navigation"');
  });
});

it("follows the calendar walkthrough with the thread and message commands in reading order", () => {
  const index = readFileSync("../docs/content/docs/index.mdx", "utf8");
  const calendar = index.indexOf("## Send and track a calendar invitation");
  const section = index.indexOf("## Inspect an email conversation");
  expect(calendar).toBeGreaterThan(-1);
  expect(section).toBeGreaterThan(calendar);
  const walkthrough = index.slice(section);
  expect(walkthrough).toContain("agenticid mail threads --limit 10");
  expect(walkthrough).toContain("agenticid mail thread <thread-id>");
  expect(walkthrough).toContain("agenticid mail read <message-id>");
  expect(walkthrough).toContain(
    'agenticid mail reply <message-id> --text "Thanks for the update."',
  );
  expect(walkthrough).toContain('<Callout type="info">\n**Which ID goes where?**');
  expect(walkthrough).toContain("[See the mail CLI command reference](/cli/mail)");
});
