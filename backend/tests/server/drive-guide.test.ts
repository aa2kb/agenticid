import { readFileSync } from "node:fs";

import { expect, it } from "vitest";

it("explains the attachment handoff between Files and the Drive limitations", () => {
  const guide = readFileSync("../docs/content/docs/guides/drive.mdx", "utf8");
  const start = guide.indexOf("## File an email attachment in a shared Drive");
  const end = guide.indexOf("## Not included yet");
  expect(guide.indexOf("## Files")).toBeGreaterThan(-1);
  expect(start).toBeGreaterThan(guide.indexOf("## Files"));
  expect(end).toBeGreaterThan(start);
  const section = guide.slice(start, end);
  expect(section.match(/^agenticid .+$/gm)).toEqual([
    "agenticid mail read msg_abc123",
    "agenticid mail attachment msg_abc123 att_def456 --out ./invoice-sample.pdf",
    'agenticid drive upload "Test Finance" ./invoice-sample.pdf --name invoice-sample.pdf',
  ]);
  expect(section).toContain(`<Callout type="info">\n**Check the reviewer's access.**`);
  expect(section).toContain("[Mail command reference](/cli/mail#agenticid-mail-attachment)");
  expect(section).toContain("[Drive command reference](/cli/drive#agenticid-drive-upload)");
});
