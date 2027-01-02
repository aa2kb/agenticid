import { describe, expect, it } from "vitest";

import { blogPostFile, POST_SETTINGS } from "../../../tests/support/blog-post-file";
import { parsePosts } from "./parse-posts";

describe("parsePosts", () => {
  it("lists published posts newest first and skips drafts", () => {
    const list = parsePosts({
      "2026-12-15-a.md": blogPostFile(POST_SETTINGS),
      "2026-12-18-b.md": blogPostFile(POST_SETTINGS.replace("2026-12-15", "2026-12-18")),
      "2026-12-19-c.md": blogPostFile(`${POST_SETTINGS}\ndraft: true`),
    });
    expect(list.map((item) => item.slug)).toEqual(["b", "a"]);
  });

  it("lists posts of the same day by address", () => {
    const list = parsePosts({
      "2026-12-15-b.md": blogPostFile(POST_SETTINGS),
      "2026-12-15-a.md": blogPostFile(POST_SETTINGS),
    });
    expect(list.map((item) => item.slug)).toEqual(["a", "b"]);
  });

  it("refuses two posts with the same address", () => {
    expect(() =>
      parsePosts({
        "2026-12-15-a.md": blogPostFile(POST_SETTINGS),
        "2026-12-16-a.md": blogPostFile(POST_SETTINGS),
      }),
    ).toThrow(/slug "a"/);
  });
});
