import { expect, it } from "vitest";

import { seedAt } from "./seed-at";

it("keeps the seeds of each handle", () => {
  const seeds = ["", "ann", "zoë", "🤖bot"].map((key) => [seedAt(key, 0), seedAt(key, 1)]);
  expect(seeds).toEqual([
    [13, 18],
    [8, 13],
    [15, 20],
    [6, 11],
  ]);
});
