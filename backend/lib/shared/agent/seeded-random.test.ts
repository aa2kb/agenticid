import { expect, it } from "vitest";

import { seededRandom } from "./seeded-random";

it("gives the same numbers for the same seed, and others for another", () => {
  const draw = (seed: number): number[] => {
    const random = seededRandom(seed);
    return [random(), random(), random()];
  };
  expect(draw(4)).toEqual(draw(4));
  expect(draw(4)).not.toEqual(draw(5));
  expect(new Set(draw(4)).size).toBe(3);
});

it("stays from 0 up to 1", () => {
  const random = seededRandom(0);
  const drawn = Array.from({ length: 500 }, () => random());
  expect(Math.min(...drawn)).toBeGreaterThanOrEqual(0);
  expect(Math.max(...drawn)).toBeLessThan(1);
});
