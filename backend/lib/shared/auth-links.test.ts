import { describe, expect, it } from "vitest";

import {
  authNavAction,
  emailFromSearch,
  redirectFromSearch,
  signInWithEmailPath,
} from "./auth-links";

describe("auth links", () => {
  it("shows Log in to visitors and Open app to signed-in users", () => {
    expect(authNavAction(false)).toEqual({ name: "Log in", href: "/sign-in" });
    expect(authNavAction(undefined)).toEqual({ name: "Log in", href: "/sign-in" });
    expect(authNavAction(true)).toEqual({ name: "Open app", href: "https://app.agenticid.cloud/" });
  });

  it("round-trips the email through the sign-in URL", () => {
    const path = signInWithEmailPath("a+b@example.com");
    expect(path).toBe("/sign-in?email=a%2Bb%40example.com");
    expect(emailFromSearch(path.split("?")[1] ?? "")).toBe("a+b@example.com");
    expect(emailFromSearch("")).toBeUndefined();
  });

  it("only redirects to same-site paths after sign-in", () => {
    expect(redirectFromSearch("?redirect=%2Fsettings")).toBe("/settings");
    expect(redirectFromSearch("?redirect=https%3A%2F%2Fevil.example")).toBe("/");
    expect(redirectFromSearch("?redirect=%2F%2Fevil.example")).toBe("/");
    expect(redirectFromSearch("")).toBe("/");
  });

  it("never returns through the retired /app prefix", () => {
    expect(redirectFromSearch("?redirect=%2Fapp")).toBe("/");
    expect(redirectFromSearch("?redirect=%2Fapp%2Finbox%3Fview%3Dall")).toBe("/");
    expect(redirectFromSearch("?redirect=%2Fapplications")).toBe("/applications");
    expect(redirectFromSearch("?redirect=%2Frepositories%3Ftab%3Dall")).toBe(
      "/repositories?tab=all",
    );
  });
});
