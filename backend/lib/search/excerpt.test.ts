import { expect, it } from "vitest";

import { excerpt } from "./excerpt";

it("keeps a short text whole, on one line", () => {
  expect(excerpt("  one\n two  ", "two")).toBe("one two");
});

it("starts a long text shortly before the first query word", () => {
  const text = `${"before ".repeat(40)}harvest ${"after ".repeat(60)}`;
  const shown = excerpt(text, "harvest");
  expect(shown).toContain("harvest");
  expect(shown.startsWith("…")).toBe(true);
  expect(shown.endsWith("…")).toBe(true);
  expect(shown).toHaveLength(202);
});
