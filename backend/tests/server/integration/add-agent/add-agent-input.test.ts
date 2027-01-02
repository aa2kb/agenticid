import "./setup";
import { agents } from "@schema";
import { describe, expect, it } from "vitest";
import { db } from "void/db";

import { AGENT_LIMIT } from "@/lib/agent/rules";

import { addAgent, agentsOf, BOT } from "./agents-screen";
import { teamOwner } from "./team-owner";

describe("POST /api/agents", () => {
  it.each([
    { ...BOT, firstName: "  " },
    { ...BOT, firstName: "x".repeat(41) },
    { ...BOT, lastName: "line\nbreak" },
    { ...BOT, firstName: "x".repeat(40), lastName: "y".repeat(40) },
    { ...BOT, slug: "-bot" },
    { ...BOT, slug: "a.b" },
    { ...BOT, slug: "x".repeat(32) },
    { ...BOT, slug: "postmaster" },
    { ...BOT, slug: "NoReply" },
    null,
  ])("refuses %j", async (input) => {
    const team = await teamOwner();
    const res = await addAgent(team.admin, input);
    expect(res.status).toBe(400);
    expect(await res.json()).toMatchObject({ error: { code: "invalid_input" } });
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it("says when the address is taken", async () => {
    const team = await teamOwner();
    expect((await addAgent(team.admin, BOT)).status).toBe(201);
    const res = await addAgent(team.admin, { firstName: "Other", slug: "Billing-Bot" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error: { code: "slug_taken", message: "That address is taken" },
    });
  });

  it(`stops at ${AGENT_LIMIT} agents`, async () => {
    const team = await teamOwner();
    const createdAt = new Date();
    await db.insert(agents).values(
      Array.from({ length: AGENT_LIMIT }, (_, index) => ({
        id: `ag_limit_${index}`,
        workspaceId: team.id,
        slug: `a${index}`,
        displayName: `A ${index}`,
        createdAt,
      })),
    );
    const res = await addAgent(team.admin, BOT);
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({
      error: { code: "agent_limit", message: "A team can have at most 50 agents" },
    });
    expect(await agentsOf(team.id)).toHaveLength(AGENT_LIMIT);
  });
});
