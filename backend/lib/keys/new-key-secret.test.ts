import { expect, it } from "vitest";

import { hasKeyPrefix } from "./has-key-prefix";
import { newKeySecret } from "./new-key-secret";

it("makes a new URL-safe key of 32 random bytes each time", () => {
  const keys = Array.from({ length: 50 }, () => newKeySecret());
  expect(new Set(keys).size).toBe(keys.length);
  for (const key of keys) {
    expect(key).toMatch(/^ia_live_[\w-]{43}$/);
    expect(hasKeyPrefix(key)).toBe(true);
  }
});
