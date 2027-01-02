import { expect, it } from "vitest";

import { headingSlug } from "./heading-slug";

it("makes slugs from titles", () => {
  expect(headingSlug("1. Send it, now!")).toBe("1-send-it-now");
});

it("has a slug for a title without letters or digits", () => {
  expect(headingSlug("???")).toBe("section");
});
