import { expect, it } from "vitest";

import { displayName } from "./display-name";

it("joins the trimmed names and skips an empty one", () => {
  expect(displayName(" Billing ", " Bot ")).toBe("Billing Bot");
  expect(displayName("Billing", "  ")).toBe("Billing");
  expect(displayName("", "Bot")).toBe("Bot");
});
