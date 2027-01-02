import { expect, it } from "vitest";

import { motionMs } from "./motion-ms";

it("is the time of the wake or the settle of that seed", () => {
  expect(motionMs({ kind: "wake", seed: 7 })).toBe(1050);
  expect(motionMs({ kind: "settle", seed: 7 })).toBe(590);
});
