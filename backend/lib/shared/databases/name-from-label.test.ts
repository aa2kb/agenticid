import { expect, it } from "vitest";

import { nameFromLabel } from "./name-from-label";

it("suggests a bare name from a label", () => {
  expect(nameFromLabel("Contact e-mail")).toBe("contact_e_mail");
  expect(nameFromLabel("  1st Café ")).toBe("st_cafe");
});
