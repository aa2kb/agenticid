/** Invitations sent twice, answered twice and answered too late. */
import "./setup";
import { agentTeamInvitations, agentTeamMembers } from "@schema";
import { expect, it } from "vitest";
import { and, db, eq } from "void/db";

import { seedWorld } from "../../../support/teams-world";
import { read } from "./response";
import type { Surface } from "./surface";
import { surfaces } from "./surfaces";

it.each(surfaces)(
  "makes one invitation and one member, however often it is repeated ($name)",
  async (surface) => {
    const { ann, bob, boss, cy, dee } = await seedWorld();
    const team = read.team(await surface.createTeam(ann, { name: "Race" })).id;
    const ids = [
      read.invitation(await surface.invite(ann, team, { agent: bob.slug })).id,
      read.invitation(await surface.invite(ann, team, { agent: bob.slug })).id,
      read.invitation(await surface.invite(ann, team, { agent: bob.slug })).id,
    ] as const;
    expect(new Set(ids).size).toBe(1);
    const sent = db
      .select()
      .from(agentTeamInvitations)
      .where(eq(agentTeamInvitations.teamId, team));
    expect(await sent).toHaveLength(1);
    await surface.answer(bob, "accept", ids[0]);
    expect((await surface.invite(ann, team, { agent: bob.slug })).code).toBe("already_member");

    // Joining an invitation twice at once, or revoking an accepted one, changes nothing further.
    const invitation = read.invitation(await surface.invite(boss, team, { agent: dee.slug })).id;
    const settled = await Promise.all([
      surface.answer(dee, "accept", invitation),
      surface.answer(dee, "accept", invitation),
    ]);
    expect(settled.every(({ ok }) => ok)).toBe(true);
    const member = and(eq(agentTeamMembers.teamId, team), eq(agentTeamMembers.agentId, dee.id));
    expect(await db.select().from(agentTeamMembers).where(member)).toHaveLength(1);
    expect((await surface.answer(boss, "revoke", invitation)).code).toBe("invitation_closed");
    // Another agent's invitation does not exist for them.
    expect((await surface.answer(cy, "accept", invitation)).code).toBe("not_found");
  },
);

/** What each interface says about an invitation that expired, was revoked or never existed. */
async function lateAnswers(surface: Surface): Promise<Record<string, string | null>> {
  const { ann, bob, cy } = await seedWorld();
  const team = read.team(await surface.createTeam(ann, { name: "Late" })).id;
  const expired = read.invitation(await surface.invite(ann, team, { agent: bob.slug })).id;
  await db
    .update(agentTeamInvitations)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(agentTeamInvitations.id, expired));
  const revoked = read.invitation(await surface.invite(ann, team, { agent: cy.slug })).id;
  await surface.answer(ann, "revoke", revoked);
  return {
    expired: (await surface.answer(bob, "accept", expired)).code,
    revoked: (await surface.answer(cy, "accept", revoked)).code,
    badRole: (await surface.setRole(ann, team, { agent: ann.slug, role: "king" })).code,
    unknown: (await surface.answer(bob, "accept", "inv_missing")).code,
    outsider: (await surface.getTeam(cy, "tm_nothing")).code,
  };
}

it.each(surfaces)("explains an answer that comes too late ($name)", async (surface) => {
  expect(await lateAnswers(surface)).toEqual({
    expired: "invitation_expired",
    revoked: "invitation_revoked",
    badRole: "invalid_role",
    unknown: "not_found",
    outsider: "not_found",
  });
});
