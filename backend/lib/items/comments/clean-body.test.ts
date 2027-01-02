import { expect, it } from "vitest";

import { COMMENT_MAX } from "@/lib/items/comment-limit";

import { cleanBody } from "./clean-body";

it("trims a comment and refuses an empty or a too long one", () => {
  const longest = "x".repeat(COMMENT_MAX);
  expect(cleanBody(`  ${longest}\n`)).toBe(longest);
  expect(() => cleanBody(" \n ")).toThrow("body: a comment cannot be empty");
  expect(() => cleanBody(`${longest}x`)).toThrow(`body: at most ${COMMENT_MAX} characters`);
});
