import { expect, it } from "vitest";

import { plainText } from "./plain-text";

it("keeps the text of links, images and code, and drops emphasis", () => {
  expect(plainText("See ![a chart](/a.png) and [the _guide_](https://x.test), **now**.")).toBe(
    "See a chart and the guide, now.",
  );
  expect(plainText("`a_b` then ``c `d` e`` and _`f*`_")).toBe("a_b then c `d` e and f*");
});

it("keeps digits that stand beside code", () => {
  expect(plainText("1`a`0`b`2")).toBe("1a0b2");
});
