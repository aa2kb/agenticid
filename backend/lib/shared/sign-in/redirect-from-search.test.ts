import { expect, it } from "vitest";

import { redirectFromSearch } from "./redirect-from-search";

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
  expect(redirectFromSearch("?redirect=%2Frepositories%3Ftab%3Dall")).toBe("/repositories?tab=all");
});
