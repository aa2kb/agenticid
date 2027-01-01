/** Two workspaces never see or change each other's teams, invitations, agents, drives or keys. */
import "./setup";
import { apiKeys } from "@schema";
import { expect, it } from "vitest";
import { db, eq } from "void/db";

import { api, cli, seedWorld } from "../../../support/teams-world";
import type { Outcome, Person, World } from "../../../support/teams-world";
import { checkDriveDenials } from "./check-drive-denials";
import { read } from "./response";
import { sharedDrive } from "./shared-drive";
import type { Surface } from "./surface";
import { surfaces } from "./surfaces";

type Foreign = { team: string; invitation: string; theirs: World };
type Answers = Record<string, Promise<Outcome>>;

/** Every operation on another workspace's team, sent at once: each of them is refused. */
function teamAnswers(surface: Surface, who: Person, { team, theirs }: Foreign): Answers {
  const { ann, bob } = theirs;
  return {
    get: surface.getTeam(who, team),
    update: surface.updateTeam(who, team, { name: "X" }),
    members: surface.members(who, team),
    role: surface.setRole(who, team, { agent: bob.slug, role: "manager" }),
    remove: surface.removeMember(who, team, bob.slug),
    leave: surface.leave(who, team),
    invite: surface.invite(who, team, { agent: "bob" }),
    transfer: surface.transfer(who, team, "bob"),
    archive: surface.archive(who, team),
    restore: surface.restore(who, team),
    activity: surface.activity(who, team),
    profile: surface.profile(who, ann.id),
    "agent activity": surface.agentActivity(who, ann.id),
    avatar: surface.setAvatar(who, ann.id, { color: "blue" }),
    randomize: surface.randomizeAvatar(who, ann.id),
  };
}

const invitationAnswers = (surface: Surface, who: Person, { invitation }: Foreign): Answers => ({
  "one invitation": surface.invitation(who, invitation),
  accept: surface.answer(who, "accept", invitation),
  decline: surface.answer(who, "decline", invitation),
  revoke: surface.answer(who, "revoke", invitation),
});

it.each(surfaces)("answer as if nothing of the other existed ($name)", async (surface) => {
  const [mine, theirs] = [await seedWorld(), await seedWorld()];
  const team = read.team(await surface.createTeam(theirs.ann, { name: "Theirs" })).id;
  const invited = await surface.invite(theirs.ann, team, { agent: theirs.bob.slug });
  const foreign = { team, invitation: read.invitation(invited).id, theirs };
  const unknown = JSON.stringify((await surface.getTeam(mine.ann, "tm_missing")).data);
  for (const who of [mine.boss, mine.ann]) {
    const answers = {
      ...teamAnswers(surface, who, foreign),
      ...invitationAnswers(surface, who, foreign),
    };
    for (const [operation, answer] of Object.entries(answers)) {
      const { code, data } = await answer;
      expect([operation, code, JSON.stringify(data)]).toEqual([operation, "not_found", unknown]);
    }
  }
  const everyTeam = await surface.listTeams(mine.boss, { status: "all" });
  expect(JSON.stringify(everyTeam.data)).not.toContain(team);
  const incoming = await surface.invitations(mine.bob);
  expect(JSON.stringify(incoming.data)).not.toContain(foreign.invitation);
});

it.each(surfaces)("keep their agents and drives to themselves ($name)", async (surface) => {
  const [mine, theirs] = [await seedWorld(), await seedWorld()];
  const team = read.team(await surface.createTeam(theirs.ann, { name: "Theirs" })).id;
  const drive = await sharedDrive(theirs.ann, "Theirs");
  expect((await surface.deactivateAgent(mine.boss, theirs.cy.id)).code).toBe("not_found");
  expect((await surface.reactivateAgent(mine.boss, theirs.cy.id)).code).toBe("not_found");
  expect((await surface.agents(mine.boss, { team })).code).toBe("not_found");
  const zed = { slug: "zed", name: "Zed", teams: [team] };
  expect((await surface.createAgent(mine.boss, zed)).ok).toBe(false);
  expect((await surface.invite(theirs.ann, team, { agent: mine.bob.id })).code).toBe(
    "invalid_agent",
  );
  expect((await surface.transfer(theirs.ann, team, mine.bob.id)).code).toBe("invalid_agent");
  await checkDriveDenials(mine, { drive, team, agentId: theirs.bob.id });
});

it("issue no keys for the other's agents", async () => {
  const [mine, theirs] = [await seedWorld(), await seedWorld()];
  const { id } = theirs.ann;
  expect((await api(mine.boss, "POST", `/v1/agents/${id}/keys`)).status).toBe(404);
  expect((await cli(mine.boss, "keys", "rotate", "--agent", id, "--yes")).ok).toBe(false);
  expect(await db.select().from(apiKeys).where(eq(apiKeys.agentId, id))).toHaveLength(1);
});
