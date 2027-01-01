import { expect, it } from "vitest";

import { overlaps } from "./overlaps";
import { tokens } from "./tokens";

it("compares the stems of the words that matter", () => {
  expect(tokens("Paying the Bills of March-12")).toEqual(["pay", "bill", "march", "12"]);
});

it("matches a word, a near-synonym and nothing else", () => {
  expect(overlaps("supplier payment", "Invoice from March")).toBe(true);
  expect(overlaps("march", "Invoice from March")).toBe(true);
  expect(overlaps("holiday", "Invoice from March")).toBe(false);
});
