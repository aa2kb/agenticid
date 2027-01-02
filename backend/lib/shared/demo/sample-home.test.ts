import { expect, it } from "vitest";

import { SAMPLE_HOME } from "./sample-home";

it("counts the sample messages up to the day of the newest one", () => {
  expect(SAMPLE_HOME.messageCount).toBe(4);
  expect(SAMPLE_HOME.days.slice(-4)).toEqual([0, 1, 1, 2]);
  expect(SAMPLE_HOME.storedBytes).toBeGreaterThan(48_213);
});

it("puts the agent with the most messages first and leaves out the ones without any", () => {
  expect(SAMPLE_HOME.busiest).toEqual([
    { slug: "billing", name: "Billing agent", count: 2 },
    { slug: "research", name: "Research agent", count: 1 },
    { slug: "support", name: "Support agent", count: 1 },
  ]);
});
