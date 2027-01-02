import { expect, it } from "vitest";

import { postSlug } from "./post-slug";

it("takes the slug setting, or the file name without its folder and date", () => {
  expect(postSlug({ file: "posts/2026-12-15-agent-inbox.md", data: {} })).toBe("agent-inbox");
  expect(postSlug({ file: "2026-12-15-agent-inbox.md", data: { slug: "inbox" } })).toBe("inbox");
});

it("refuses an address that is not lower-case words joined by dashes", () => {
  expect(() => postSlug({ file: "Agent Inbox.md", data: {} })).toThrow(
    'Agent Inbox.md: the slug "Agent Inbox" must be lower-case words joined by dashes',
  );
});
