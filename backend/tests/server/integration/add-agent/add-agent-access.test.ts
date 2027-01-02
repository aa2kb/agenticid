import "./setup";
import { workspaces } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { TEST_ORIGIN } from "../../../support/app";
import { signIn } from "../../../support/clerk";
import { addAgent, agentsOf, agentsPage, BOT, JSON_HEADERS } from "./agents-screen";
import { teamOwner } from "./team-owner";

describe("POST /api/agents", () => {
  it("refuses members and sessions without a role, and tells the screen", async () => {
    const team = await teamOwner();
    for (const token of [team.member, team.noRole]) {
      const res = await addAgent(token, BOT);
      expect(res.status).toBe(403);
      expect(await res.json()).toMatchObject({ error: { code: "not_allowed" } });
      expect((await agentsPage(token)).creation.allowed).toBe(false);
    }
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it("refuses a session with no workspace and a suspended workspace", async () => {
    const stranger = signIn("stranger@example.com", "No", "Team");
    expect((await addAgent(stranger.token, BOT)).status).toBe(403);
    const team = await teamOwner();
    await db.update(workspaces).set({ status: "suspended" }).where(eq(workspaces.id, team.id));
    const res = await addAgent(team.admin, BOT);
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ error: { code: "not_allowed" } });
    expect(await agentsOf(team.id)).toHaveLength(0);
  });

  it("needs a session, this app's Origin and a JSON body", async () => {
    const team = await teamOwner();
    expect((await addAgent(undefined, BOT)).status).toBe(401);
    expect((await addAgent(team.admin, BOT, { "content-type": "application/json" })).status).toBe(
      403,
    );
    const foreign = await addAgent(team.admin, BOT, {
      ...JSON_HEADERS,
      origin: "https://evil.example",
    });
    expect(await foreign.json()).toMatchObject({ error: { code: "bad_origin" } });
    expect(
      (await addAgent(team.admin, BOT, { origin: TEST_ORIGIN, "content-type": "text/plain" }))
        .status,
    ).toBe(415);
    expect(await agentsOf(team.id)).toHaveLength(0);
  });
});
