import { expect, it } from "vitest";

import { sampleAgent } from "./sample-agent";

it("gives an agent and the agents that report to it", () => {
  const { agent, reports } = sampleAgent("operations");
  expect(agent).toMatchObject({ name: "Operations lead", manager: null });
  expect(reports.map((report) => report.slug)).toEqual(["billing", "support"]);
});

it("is empty for an agent that is not in the sample", () => {
  expect(sampleAgent("sales")).toEqual({ agent: null, reports: [] });
});
