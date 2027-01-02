/** Home's numbers: real counts by UTC day, and only ever the workspace's own rows. */
import "./setup";
import { describe, expect, it } from "vitest";

import { homeStats, NO_STATS } from "@/server/home";

import { NOW, seedTeam } from "./seed-home";

describe("homeStats", () => {
  it("counts agents, messages and bytes of one workspace", async () => {
    const stats = await homeStats("ws_alpha", NOW);
    expect(stats).toMatchObject({
      activeAgents: 6,
      deactivatedAgents: 1,
      messageCount: 9,
      storedBytes: 1000 + 8 * 100 + 50,
    });
  });

  it("puts each message on its UTC day, 14 days ending today", async () => {
    const { days } = await homeStats("ws_alpha", NOW);
    expect(days).toEqual([1, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1]);
  });

  it("names the five busiest agents of the last 30 days, ties by address", async () => {
    const { busiest } = await homeStats("ws_alpha", NOW);
    expect(busiest).toEqual([
      { slug: "ada", name: "ADA", count: 2 },
      { slug: "bo", name: "BO", count: 2 },
      { slug: "cy", name: "CY", count: 1 },
      { slug: "dee", name: "DEE", count: 1 },
      { slug: "eve", name: "EVE", count: 1 },
    ]);
  });

  it("is all zeros for a workspace with nothing", async () => {
    await seedTeam("empty", []);
    expect(await homeStats("ws_empty", NOW)).toEqual(NO_STATS);
  });
});
