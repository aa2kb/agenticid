import { expect, it } from "vitest";

import { cursorText } from "./cursor-text";
import { timeCursor } from "./time-cursor";

it("reads back the place it wrote, in a form that fits in a web address", () => {
  const cursor = timeCursor.encode(1_767_225_600_000, "cm_??>>");
  expect(cursor).toMatch(/^[\w-]+$/u);
  expect(timeCursor.decode(cursor)).toEqual([1_767_225_600_000, "cm_??>>"]);
});

it("refuses a cursor it did not write", () => {
  for (const cursor of ["%%%", "", cursorText.encode("soon|cm_1"), cursorText.encode("12")]) {
    expect(() => timeCursor.decode(cursor)).toThrow("The cursor is not valid");
  }
});
