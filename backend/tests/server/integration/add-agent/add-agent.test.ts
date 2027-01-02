import "./setup";
import { auditLog, mailboxes, users } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { addAgent, agentsOf, agentsPage, BOT } from "./agents-screen";
import { teamOwner } from "./team-owner";

describe("POST /api/agents", () => {
  it("lets an admin add an agent with its address, recorded under the member", async () => {
    const team = await teamOwner();
    const res = await addAgent(team.admin, BOT);
    expect(res.status).toBe(201);
    const address = `billing-bot.${team.slug}@mail.agenticid.cloud`;
    expect(await res.json()).toEqual({
      agent: { slug: "billing-bot", name: "Billing Bot", address },
    });

    const [agent] = await agentsOf(team.id);
    expect(agent).toMatchObject({
      slug: "billing-bot",
      displayName: "Billing Bot",
      title: "",
      team: "",
      managerId: null,
      status: "active",
    });
    expect(
      await db.select().from(mailboxes).where(eq(mailboxes.workspaceId, team.id)),
    ).toMatchObject([{ agentId: agent?.id, address }]);
    const [me] = await db.select().from(users).where(eq(users.email, team.who.email));
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, team.id));
    expect(log.filter((e) => e.action === "agent.created")).toMatchObject([
      { actorType: "member", actorId: me?.id, targetId: agent?.id },
    ]);

    const page = await agentsPage(team.admin);
    expect(page.creation).toEqual({ allowed: true, suffix: `.${team.slug}@mail.agenticid.cloud` });
    expect(page.agents).toMatchObject([{ name: "Billing Bot", address }]);
  });

  it("only ever adds to, and shows, the session's own workspace", async () => {
    const [mine, theirs] = [await teamOwner(), await teamOwner()];
    expect((await addAgent(mine.admin, { ...BOT, workspaceId: theirs.id })).status).toBe(400);
    expect((await addAgent(mine.admin, BOT)).status).toBe(201);
    expect(await agentsOf(theirs.id)).toHaveLength(0);
    expect((await agentsPage(theirs.admin)).agents).toEqual([]);
    // The same address part is free in another workspace.
    expect((await addAgent(theirs.admin, BOT)).status).toBe(201);
    expect(await agentsOf(mine.id)).toHaveLength(1);
  });

  it.each(["support", "billing", "help", "test", "admin"])(
    "accepts %s: the workspace is part of the address",
    async (slug) => {
      const team = await teamOwner();
      expect((await addAgent(team.admin, { ...BOT, slug })).status).toBe(201);
    },
  );
});
