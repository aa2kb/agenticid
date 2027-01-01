import { expect, it } from "vitest";

import { cursorText } from "./cursor-text";

it.each(["1735700000|row_1", "Zoë", "تقرير المبيعات", "Launch 🚀"])("carries %s", (text) => {
  const cursor = cursorText.encode(text);
  expect(cursor).toMatch(/^[\w-]+$/);
  expect(cursorText.decode(cursor)).toBe(text);
});

it("answers null for a cursor it did not make", () => {
  expect(cursorText.decode("not a cursor!")).toBeNull();
  expect(cursorText.decode("_w")).toBeNull();
});
