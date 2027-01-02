import { expect, it } from "vitest";

import { MAX_BODY_CHARS, readableText } from "./readable-text";

it("prefers the plain text, and falls back to the words of the HTML", async () => {
  expect(await readableText({ text: " Plain. ", html: "<p>Rich.</p>" })).toBe("Plain.");
  expect(await readableText({ text: " \n ", html: "<p>Rich.</p><script>x()</script>" })).toBe(
    "Rich.",
  );
  expect(await readableText({ text: null, html: null })).toBe("");
});

it("cuts a very long text", async () => {
  expect(await readableText({ text: "a".repeat(MAX_BODY_CHARS + 1) })).toHaveLength(MAX_BODY_CHARS);
});
