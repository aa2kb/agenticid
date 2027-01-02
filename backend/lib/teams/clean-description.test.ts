import { expect, it } from "vitest";

import { ApiProblemError } from "../api/problem";
import { cleanDescription } from "./clean-description";

it("keeps lines and tabs, without spaces around the text", () => {
  expect(cleanDescription(" Market\n\tresearch ")).toBe("Market\n\tresearch");
  expect(cleanDescription("")).toBe("");
});

it("refuses other control characters", () => {
  expect(() => cleanDescription("Bell \u{7}")).toThrow(
    new ApiProblemError(400, "invalid_request", "description: No control characters"),
  );
});

it("refuses a text of more than 280 characters", () => {
  expect(() => cleanDescription("x".repeat(300))).toThrow(
    new ApiProblemError(400, "invalid_request", "description: At most 280 characters"),
  );
});
