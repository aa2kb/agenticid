import { expect, it } from "vitest";

import { agentSlugFromName } from "./agent-slug-from-name";

it("writes the name without accents, spaces or capitals", () => {
  expect(agentSlugFromName("Zoë", "Billing Bot")).toBe("zoe-billing-bot");
});

it("stops at the longest address, without a hyphen at its end", () => {
  const long = "a".repeat(30);
  expect(agentSlugFromName(long, "bot")).toBe(long);
  expect(agentSlugFromName("a".repeat(40), "")).toBe("a".repeat(31));
});
