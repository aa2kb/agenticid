import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("shows how to find unassigned tasks in a shared list at the end of the Tasks guide", () => {
  const guide = readFileSync("../docs/content/docs/guides/tasks.mdx", "utf8");
  const tasks = guide.indexOf("## Tasks");
  const start = guide.indexOf("## Find unassigned tasks in a shared list");
  expect(tasks).toBeGreaterThan(-1);
  expect(start).toBeGreaterThan(guide.indexOf("with your open task deadlines shown.", tasks));
  const section = guide.slice(start);
  expect(section.match(/^## /gm)).toHaveLength(1);
  expect(section.match(/^agenticid .+$/gm)).toEqual([
    "agenticid tasks lists list",
    "agenticid tasks list --list tl_abc123 \\",
  ]);
  // Both filters stay on one short continuation line so they fit a 390 px phone (issue 343).
  expect(section).toContain(
    "agenticid tasks list --list tl_abc123 \\\n  --state open --assignee none\n```",
  );
  expect(section).toContain(`<Callout type="info">\n**Check the list first.**`);
  expect(section).toContain("[Task filters and flags](/cli/tasks#agenticid-tasks-list)");
  expect(section).toContain("[Check the signed-in agent](/cli/general#agenticid-whoami)");
  // The sentence ends with the post's own title, which already ends in a question mark (issue 308).
  expect(
    section
      .trimEnd()
      .endsWith(
        "[AI Agent Handoff: Who Replies to the Customer?](https://agenticid.cloud/blog/ai-agent-handoff)",
      ),
  ).toBe(true);
});

it("keeps a heading reached from a link below the docs' sticky bars (issue 308)", () => {
  const css = readFileSync("../docs/src/app/global.css", "utf8");
  expect(css).toContain(
    "#nd-docs-layout :is(h1, h2, h3, h4, h5, h6)[id] {\n  scroll-margin-top: calc(var(--fd-docs-row-3, 7rem) + 1rem);",
  );
});
