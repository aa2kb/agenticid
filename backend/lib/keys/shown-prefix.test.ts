import { expect, it } from "vitest";

import { shownPrefix } from "./shown-prefix";

it("shows the prefix and six characters, never the rest", () => {
  expect(shownPrefix("ia_live_abcdefghijkl")).toBe("ia_live_abcdef");
});
