import { describe, expect, it } from "vitest";
import { hasProfile } from "./auth-client";

describe("hasProfile", () => {
  it("needs a first and last name", () => {
    expect(hasProfile(null)).toBe(false);
    expect(hasProfile({ id: "us_1", email: "a@example.com", firstName: "A", lastName: "" })).toBe(false);
    expect(hasProfile({ id: "us_1", email: "a@example.com", firstName: "A", lastName: "B" })).toBe(true);
  });
});
