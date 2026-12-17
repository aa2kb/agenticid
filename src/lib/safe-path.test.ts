import { describe, expect, it } from "vitest";
import { redirectFromSearch } from "./auth-links";
import { safePath } from "./safe-path";

describe("safePath", () => {
  it("keeps a path of this site, with its query and hash", () => {
    expect(safePath("/app/inbox?agent=billing#top")).toBe("/app/inbox?agent=billing#top");
  });

  it.each(["//evil.example", "/\\evil.example", "/\t/evil.example", "/\n/evil.example", "/.//evil.example", "https://evil.example", "javascript:alert(1)", "app", "", null])(
    "refuses %j",
    (target) => {
      expect(safePath(target)).toBeNull();
    },
  );

  it("sends a crafted sign-in link to the app instead", () => {
    expect(redirectFromSearch("?redirect=%2F%5Cevil.example")).toBe("/app");
  });
});
