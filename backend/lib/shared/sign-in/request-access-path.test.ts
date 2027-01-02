import { expect, it } from "vitest";

import { requestAccessPath } from "./request-access-path";

it("fills in the email when there is one", () => {
  expect(requestAccessPath("a+b@example.com")).toBe("/request-access?email=a%2Bb%40example.com");
  expect(requestAccessPath("")).toBe("/request-access");
});
