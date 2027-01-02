import { expect, it } from "vitest";

import { optionalText } from "./optional-text";

const author = (value: unknown): string =>
  optionalText({ file: "x.md", data: { author: value } }, "author");

it("reads the text, or an empty text when the setting is missing", () => {
  expect(author(" Sam ")).toBe("Sam");
  expect([author(null), author("")]).toEqual(["", ""]);
  expect(optionalText({ file: "x.md", data: {} }, "author")).toBe("");
});

it("refuses a setting that is not text", () => {
  expect(() => author(["Sam"])).toThrow('x.md: front matter "author" must be text');
});
