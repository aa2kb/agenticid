import { expect, it } from "vitest";

import { AVATAR_SHAPES } from "@/lib/agent/avatar";

import { blobPath } from "./blob-path";

it("gives each shape its own outline", () => {
  expect(new Set(AVATAR_SHAPES.map((shape) => blobPath(shape))).size).toBe(AVATAR_SHAPES.length);
});

it("draws one closed curve that starts at the top", () => {
  for (const shape of AVATAR_SHAPES) expect(blobPath(shape)).toMatch(/^M0 -16\.8C[^MZ]+Z$/);
});
