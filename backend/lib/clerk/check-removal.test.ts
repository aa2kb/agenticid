import { expect, it, vi } from "vitest";

import { checkRemoval } from "./check-removal";

it.each([
  [0, 0],
  [1, 1],
  [2, 8],
  [3, 12],
])("lets %i of %i go", (removed, total) => {
  expect(() => {
    checkRemoval(removed, total);
  }).not.toThrow();
});

it.each([
  [2, 7],
  [3, 11],
  [4, 1000],
])("stops when %i of %i would go", (removed, total) => {
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  expect(() => {
    checkRemoval(removed, total);
  }).toThrow("Unusual deletion count");
  expect(warn).toHaveBeenCalledTimes(1);
  warn.mockRestore();
});
