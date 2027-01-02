import { expect, it } from "vitest";

import { contrastRatio } from "./contrast-ratio";

it("goes from 1 for the same colour to 21 for black on white, whichever comes first", () => {
  expect(contrastRatio("#2563eb", "#2563eb")).toBe(1);
  expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 5);
  expect(contrastRatio("#ffffff", "#000000")).toBeCloseTo(21, 5);
});

it("puts the well-known greys on the right side of 4.5", () => {
  expect(contrastRatio("#767676", "#ffffff")).toBeGreaterThan(4.5);
  expect(contrastRatio("#777777", "#ffffff")).toBeLessThan(4.5);
});

it("weighs green above red above blue", () => {
  const onBlack = ["#00ff00", "#ff0000", "#0000ff"].map((color) => contrastRatio(color, "#000000"));
  expect(onBlack.map((ratio) => ratio.toFixed(2))).toEqual(["15.30", "5.25", "2.44"]);
});
