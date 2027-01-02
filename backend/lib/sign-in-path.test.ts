import { describe, expect, it } from "vitest";

import { signInPath } from "./sign-in-path";

describe("signInPath", () => {
  it("returns to same-site paths only", () => {
    expect(signInPath("/settings?x=1")).toBe("/sign-in?redirect=%2Fsettings%3Fx%3D1");
    expect(signInPath("//evil.example")).toBe("/sign-in?redirect=%2F");
  });
});
