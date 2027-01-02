import { expect, it } from "vitest";

import { poseOf } from "./pose-of";

it("keeps the pose of each seed", () => {
  expect(poseOf(0)).toEqual({
    wake: 1.55,
    settle: 0.48,
    delay: [0.06, 0.02],
    glance: { x: -1.0588899802416563, y: 0.1830519107170403 },
    hold: { x: -0.37, y: 0.06 },
    lean: -2.13,
    squash: 0.02,
  });
  expect(poseOf(23)).toEqual({
    wake: 1.16,
    settle: 0.58,
    delay: [0.05, 0.05],
    glance: { x: -1.6651315272785723, y: -0.661281790630892 },
    hold: { x: -0.58, y: -0.23 },
    lean: 3.02,
    squash: 0.01,
  });
});
