import { expect, it } from "vitest";

import { postKeywords } from "./post-keywords";

const keywords = (data: Record<string, unknown>): string[] => postKeywords({ file: "x.md", data });

it("reads a list or text with commas, and leaves out empty words", () => {
  expect(keywords({ keywords: ["agent email", 2026, ""] })).toEqual(["agent email", "2026"]);
  expect(keywords({ keywords: "agent email, , inbox" })).toEqual(["agent email", "inbox"]);
  expect(keywords({ keyword: "agent email" })).toEqual(["agent email"]);
});

it("is empty when the post has none", () => {
  expect(keywords({})).toEqual([]);
});
