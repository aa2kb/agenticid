import { expect, it } from "vitest";

import { agentSlugError } from "./agent-slug-error";

it.each(["a", "billing-bot", "a".repeat(31)])("accepts %j", (slug) => {
  expect(agentSlugError(slug)).toBeNull();
});

it.each(["", "-bot", "bot-", "Bot", "a b", "a".repeat(32)])("refuses the text %j", (slug) => {
  expect(agentSlugError(slug)).toBe("Address: up to 31 letters, numbers or hyphens");
});

it("refuses a reserved address", () => {
  expect(agentSlugError("postmaster")).toBe("That address is reserved");
});
