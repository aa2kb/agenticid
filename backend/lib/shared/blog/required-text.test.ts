import { expect, it } from "vitest";

import type { FrontMatter } from "./read-front-matter";
import { requiredText } from "./required-text";

const front = (title: unknown): FrontMatter => ({ file: "x.md", data: { title } });

it("reads the text without spaces around it", () => {
  expect(requiredText(front(" An inbox "), "title")).toBe("An inbox");
});

it.each([undefined, null, ""])("refuses a missing setting (%o)", (value) => {
  expect(() => requiredText(front(value), "title")).toThrow(
    'x.md: front matter "title" is missing',
  );
});

it("refuses a setting that is not text", () => {
  expect(() => requiredText(front(42), "title")).toThrow('x.md: front matter "title" must be text');
});
