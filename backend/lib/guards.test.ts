import { describe, expect, it } from "vitest";
import { signInPath } from "./guards";

describe("signInPath", () => {
  it("returns to same-site paths only", () => {
    expect(signInPath("/app/settings?x=1")).toBe("/sign-in?redirect=%2Fapp%2Fsettings%3Fx%3D1");
    expect(signInPath("//evil.example")).toBe("/sign-in?redirect=%2Fapp");
  });
});
