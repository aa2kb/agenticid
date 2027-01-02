import { expect, it } from "vitest";

import { emailFromSearch } from "./email-from-search";
import { signInWithEmailPath } from "./sign-in-with-email-path";

it("round-trips the email through the sign-in URL", () => {
  const path = signInWithEmailPath("a+b@example.com");
  expect(path).toBe("/sign-in?email=a%2Bb%40example.com");
  expect(emailFromSearch(path.split("?")[1] ?? "")).toBe("a+b@example.com");
  expect(emailFromSearch("")).toBeUndefined();
});
