import { describe, expect, it } from "vitest";
import { clerkPublishableKey } from "./env";

describe("clerkPublishableKey", () => {
  it("reads the build-time key", () => {
    expect(clerkPublishableKey({ VITE_CLERK_PUBLISHABLE_KEY: " pk_test_x " })).toBe("pk_test_x");
  });

  it("fails clearly when missing", () => {
    expect(() => clerkPublishableKey({})).toThrow(/VITE_CLERK_PUBLISHABLE_KEY/);
  });
});
