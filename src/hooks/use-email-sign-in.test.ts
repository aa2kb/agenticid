import { describe, expect, it } from "vitest";
import { shownStep, signInStep } from "./use-email-sign-in";

describe("signInStep", () => {
  const named = { id: "user_1", email: "a@example.com", firstName: "A", lastName: "B" };
  it("lets the session decide once signed in", () => {
    expect(signInStep(false, named, null)).toBe("done");
    expect(signInStep(false, { ...named, lastName: " " }, null)).toBe("name");
  });
  it("shows the email step while the session loads, then the code and name steps", () => {
    expect(signInStep(true, null, null)).toBe("email");
    expect(signInStep(false, null, "a@example.com")).toBe("code");
    expect(signInStep(false, null, "a@example.com", true)).toBe("name");
  });
  it("keeps the last step on screen while leaving", () => {
    expect(shownStep("done", "", "a@example.com")).toBe("code");
    expect(shownStep("done", "Ana", "a@example.com")).toBe("name");
    expect(shownStep("email", "", null)).toBe("email");
  });
});
