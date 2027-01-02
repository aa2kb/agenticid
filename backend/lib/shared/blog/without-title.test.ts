import { expect, it } from "vitest";

import { withoutTitle } from "./without-title";

it("drops a first heading that repeats the title", () => {
  expect(withoutTitle("# An inbox\n\nText.", "An inbox")).toBe("Text.");
  expect(withoutTitle("# An inbox", "An inbox")).toBe("");
});

it("keeps every other start", () => {
  expect(withoutTitle("# Another\n\nText.", "An inbox")).toBe("# Another\n\nText.");
  expect(withoutTitle("## An inbox\n\nText.", "An inbox")).toBe("## An inbox\n\nText.");
});
