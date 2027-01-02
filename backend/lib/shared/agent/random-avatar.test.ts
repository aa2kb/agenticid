import { expect, it } from "vitest";

import { randomAvatar } from "./random-avatar";

it("draws the shape, then the eyes, then the colour", () => {
  const draws = [0.99, 0.5, 0];
  expect(randomAvatar(() => draws.shift() ?? 0)).toEqual({
    shape: "ripple",
    eyes: "round",
    color: "emerald",
  });
});
