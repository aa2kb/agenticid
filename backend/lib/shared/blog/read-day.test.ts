import { expect, it } from "vitest";

import { optionalText } from "./optional-text";
import { readDay } from "./read-day";
import type { FrontMatter } from "./read-front-matter";
import { requiredText } from "./required-text";

const front = (date: unknown): FrontMatter => ({ file: "x.md", data: { date } });

it("reads a day written as text or as a date", () => {
  expect(readDay(front(" 2026-12-15 "), "date", requiredText)).toBe("2026-12-15");
  expect(readDay(front(new Date("2026-12-15T00:00:00Z")), "date", requiredText)).toBe("2026-12-15");
});

it("refuses text that is not a day", () => {
  const message = 'x.md: front matter "date" must be a date like 2026-12-15';
  expect(() => readDay(front("15 Dec"), "date", requiredText)).toThrow(message);
  expect(() => readDay(front("2026-13-45"), "date", optionalText)).toThrow(message);
});

it("accepts a missing day only when it is optional", () => {
  expect(readDay(front(null), "date", optionalText)).toBe("");
  expect(() => readDay(front(null), "date", requiredText)).toThrow('"date" is missing');
});
