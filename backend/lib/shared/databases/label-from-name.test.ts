import { expect, it } from "vitest";

import { labelFromName } from "./label-from-name";

it("writes a bare name as a label", () => {
  expect(labelFromName("contact_email")).toBe("Contact email");
  expect(labelFromName("")).toBe("");
});
