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
    "agenticid tasks list --list tl_abc123 --state open --assignee none",
  ]);
  expect(section).toContain(`<Callout type="info">\n**Check the list first.**`);
  expect(section).toContain("[Task filters and flags](/cli/tasks#agenticid-tasks-list)");
  expect(section).toContain("[Check the signed-in agent](/cli/general#agenticid-whoami)");
  expect(section).toContain("(https://agenticid.cloud/blog/ai-agent-handoff)");
});
