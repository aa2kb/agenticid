import { expect, it } from "vitest";

import { wordScore } from "./word-score";
import { wordSets } from "./word-sets";

it("counts a near-synonym for half a word", () => {
  const text = wordSets("Invoice from March");
  expect(wordScore(text, ["invoice", "march"])).toBe(1);
  expect(wordScore(text, ["supplier", "march"])).toBe(0.75);
  expect(wordScore(text, ["holiday"])).toBe(0);
});
