import { describe, expect, it } from "vitest";

import { safePath } from "./safe-path";
import { redirectFromSearch } from "./sign-in/redirect-from-search";

describe("safePath", () => {
  it("keeps a path of this site, with its query and hash", () => {
    expect(safePath("/inbox?agent=billing#top")).toBe("/inbox?agent=billing#top");
  });

  it.each([
    "//evil.example",
    String.raw`/\evil.example`,
    "/\t/evil.example",
    "/\n/evil.example",
    "/.//evil.example",
    "https://evil.example",
    ["javascript", "alert(1)"].join(":"),
    "app",
    "",
    null,
  ])("refuses %j", (target) => {
    expect(safePath(target)).toBeNull();
  });

  it("sends a crafted sign-in link to the app instead", () => {
    expect(redirectFromSearch("?redirect=%2F%5Cevil.example")).toBe("/");
  });
});
