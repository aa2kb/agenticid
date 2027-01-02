import { expect, it } from "vitest";

import { hasKeyPrefix } from "./has-key-prefix";

it("knows new keys and the ones issued earlier, and nothing else", () => {
  expect(hasKeyPrefix("ia_live_abc")).toBe(true);
  expect(hasKeyPrefix("ia_test_abc")).toBe(true);
  for (const secret of ["", "ia_", "sk_live_abc", "xia_live_abc", "IA_LIVE_abc"]) {
    expect(hasKeyPrefix(secret)).toBe(false);
  }
});
