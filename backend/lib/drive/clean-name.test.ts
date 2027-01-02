import { expect, it } from "vitest";

import { cleanName } from "./clean-name";

it("says why a name is refused", () => {
  const character = "A name cannot contain slashes or control characters";
  const message = (raw: string, max?: number): unknown => cleanName(raw, max);
  expect(message("   ")).toEqual({ ok: false, message: "Give it a name" });
  expect(message("abcd", 3)).toEqual({ ok: false, message: "Names can have up to 3 characters" });
  expect(message("..")).toEqual({ ok: false, message: "That name is not allowed" });
  for (const raw of ["a/b", String.raw`a\b`, "a\u0000b", "a\u001Fb", "a\u007Fb"]) {
    expect(message(raw)).toEqual({ ok: false, message: character });
  }
});

it("keeps spaces, emoji and letters beyond ASCII, and composes accents", () => {
  const name = "Re\u0301sume\u0301 \u{1F600} \u0080.pdf";
  const composed = "R\u00E9sum\u00E9 \u{1F600} \u0080.pdf";
  expect(cleanName(name)).toEqual({ ok: true, name: composed, key: composed.toLowerCase() });
});
