import { expect, it } from "vitest";

import { pagePassage } from "./page-passage";

const text = "[[page 3]]\nRed hats\n\n[[page 4]]\nBlue gloves";

it("names the page that holds the words", () => {
  expect(pagePassage({ first: 1, last: 9 }, text, "blue gloves")).toBe("Page 4 · Blue gloves");
});

it("names the whole range when the page is not certain", () => {
  expect(pagePassage({ first: 1, last: 9 }, text, "boots")).toMatch(/^Pages 1–9 · Red hats/);
  expect(pagePassage({ first: 5, last: 9 }, text, "blue gloves")).toMatch(/^Pages 5–9 · /);
});
