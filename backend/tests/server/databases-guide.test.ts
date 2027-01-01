import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("shows how to check who changed a row between the row history notes and Sharing (issue 323)", () => {
  const guide = readFileSync("../docs/content/docs/guides/databases.mdx", "utf8");
  const rows = guide.indexOf("## Rows, filters and history");
  const end = guide.indexOf("an Owner can remove anyone's.", rows);
  const start = guide.indexOf("## Check who changed a database row");
  const sharing = guide.indexOf("## Sharing");
  expect(rows).toBeGreaterThan(-1);
  expect(start).toBeGreaterThan(end);
  expect(sharing).toBeGreaterThan(start);
  const section = guide.slice(start, sharing);
  expect(section.match(/^## /gm)).toHaveLength(1);
  expect(section.match(/^agenticid .+$/gm)).toEqual([
    "agenticid databases rows get \\",
    "agenticid databases timeline \\",
  ]);
  expect(section).toContain(`<Callout type="info">\n**Check the last page.**`);
  // Short continuation lines keep both row IDs and the filter visible on a 390 px phone, clear of Copy (issue 346).
  expect(section).toContain(
    "agenticid databases rows get \\\n  dbs_abc123 orders rec_abc123\nagenticid databases timeline \\\n  dbs_abc123 orders rec_abc123 \\\n  --filter activity\n```",
  );
  expect(section).toContain("[Find a row ID](/cli/databases#agenticid-databases-rows-list)");
  expect(section).toContain(
    "[Timeline filters and paging](/cli/databases#agenticid-databases-timeline)",
  );
  expect(section).toContain("(https://agenticid.cloud/blog/ai-agent-race-conditions)");
});
