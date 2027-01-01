import { expect, it } from "vitest";

import { newRepoFields } from "./new-repo-fields";

it("trims the name and the description", () => {
  expect(newRepoFields({ name: " notes ", description: " Mine " })).toEqual({
    name: "notes",
    description: "Mine",
  });
});

it("refuses a name that Git or a URL cannot carry, and a long description", () => {
  for (const name of ["", ".hidden", "two words", "notes.git", "a".repeat(101)]) {
    expect(() => newRepoFields({ name })).toThrow("Use 1 to 100 letters");
  }
  const description = "a".repeat(501);
  expect(() => newRepoFields({ name: "notes", description })).toThrow("500 characters at most");
});
