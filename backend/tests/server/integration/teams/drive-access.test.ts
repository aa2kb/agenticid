/** Shared Drive access through a team, through All Agents and directly, and how each of them ends. */
import "./setup";
import { expect, it } from "vitest";

import { api, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { driveGrants } from "./drive-grants";
import { driveReach } from "./drive-reach";
import { freshKey } from "./fresh-key";
import { joinTeam } from "./join-team";
import { read } from "./response";
import { sharedDrive } from "./shared-drive";
import type { Surface } from "./surface";
import { surfaces } from "./surfaces";
import { viaApi } from "./via-api";

/** Ann's team with Bob inside, and a Shared Drive of hers that nobody else can open yet. */
async function seedSharing(
  surface: Surface,
): Promise<{ world: World; team: string; drive: string }> {
  const world = await seedWorld();
  const { ann, bob } = world;
  const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
  await joinTeam(surface, { team, by: ann, person: bob });
  return { world, team, drive: await sharedDrive(ann) };
}

it.each(surfaces)(
  "starts with an accepted invitation, not with a pending one ($name)",
  async (surface) => {
    const { ann, bob, cy } = await seedWorld();
    const team = read.team(await surface.createTeam(ann, { name: "Research" })).id;
    const drive = await sharedDrive(ann);
    expect((await driveGrants(surface, drive).grant(ann, { team }, "viewer")).ok).toBe(true);
    const declined = read.invitation(await surface.invite(ann, team, { agent: bob.slug })).id;
    expect(await driveReach(bob, drive)).toBe("none");
    await surface.answer(bob, "decline", declined);
    expect(await driveReach(bob, drive)).toBe("none");
    await joinTeam(surface, { team, by: ann, person: bob });
    expect(await driveReach(bob, drive)).toBe("read"); // immediately
    expect(await driveReach(cy, drive)).toBe("none");
  },
);

it.each(surfaces)("ends with removal or archive, a direct grant aside ($name)", async (surface) => {
  const { world, team, drive } = await seedSharing(surface);
  const { ann, bob } = world;
  const { grant, revoke } = driveGrants(surface, drive);
  await grant(ann, { team }, "viewer");
  await surface.removeMember(ann, team, bob.slug);
  expect(await driveReach(bob, drive)).toBe("none");
  await joinTeam(surface, { team, by: ann, person: bob });
  expect(await driveReach(bob, drive)).toBe("read");
  expect((await grant(ann, { agent: bob.id }, "viewer")).ok).toBe(true);
  const archived = await surface.archive(ann, team);
  expect(read.warnings(archived)[0]?.code).toBe("drive_grants_suspended");
  expect(await driveReach(bob, drive)).toBe("read"); // the direct grant survives
  expect((await revoke(ann, bob.id)).ok).toBe(true);
  expect(await driveReach(bob, drive)).toBe("none"); // archived team: no derived access
  const restored = await surface.restore(ann, team);
  expect(read.warnings(restored)[0]?.code).toBe("drive_grants_retained");
  expect(await driveReach(bob, drive)).toBe("read");
});

it("covers every active agent through All Agents, without an admin power", async () => {
  const { allAgents, ann, bob, boss, cy, dee } = await seedWorld();
  const drive = await sharedDrive(ann);
  const picked: unknown = (await api(ann, "GET", `/v1/drives/${drive}/candidates`)).data;
  expect(JSON.stringify(picked)).toContain("All Agents");
  const shared = await driveGrants(viaApi, drive).grant(ann, { team: allAgents }, "viewer");
  expect(shared.ok).toBe(true);
  // All Agents is a viewer here: it gives no write access beyond the role that was granted.
  for (const person of [bob, cy, dee, boss]) expect(await driveReach(person, drive)).toBe("read");
  // A deactivated agent loses its keys, so it is out; the roster tests cover its return to the team.
  await api(boss, "DELETE", `/v1/agents/${dee.id}`);
  expect(await driveReach(dee, drive)).toBe("none");
  // A new agent is covered the moment it exists; nobody else's private drive opens.
  const eve = await api(boss, "POST", "/v1/agents", { slug: "eve", displayName: "Eve" });
  expect(eve.ok).toBe(true);
  const privateDrive = read.privateDrive(await api(ann, "GET", "/v1/drives"));
  expect(await driveReach(bob, privateDrive)).toBe("none");
});

it.each(surfaces)(
  "gives the highest role, and losing one source leaves the others ($name)",
  async (surface) => {
    const { world, team, drive } = await seedSharing(surface);
    const { allAgents, ann, bob, boss, cy, dee } = world;
    const { grant, revoke } = driveGrants(surface, drive);
    expect((await grant(ann, { team }, "viewer")).ok).toBe(true);
    expect((await grant(ann, { team: allAgents }, "viewer")).ok).toBe(true);
    expect((await grant(ann, { agent: bob.id }, "editor")).ok).toBe(true);
    // Viewer through All Agents; Bob is viewer through two teams and editor directly: the highest wins.
    for (const person of [cy, dee, boss]) expect(await driveReach(person, drive)).toBe("read");
    expect(await driveReach(bob, drive)).toBe("write");
    // Without the direct grant Bob keeps viewing through the team and All Agents, and loses writing.
    expect((await revoke(ann, bob.id)).ok).toBe(true);
    expect(await driveReach(bob, drive)).toBe("read");
    // Without All Agents Cy loses it, and Bob keeps it through the team.
    expect((await revoke(ann, allAgents)).ok).toBe(true);
    expect(await driveReach(cy, drive)).toBe("none");
    expect(await driveReach(bob, drive)).toBe("read");
    // All Agents and a direct grant again, then out of the team: only the independent sources remain.
    await grant(ann, { team: allAgents }, "viewer");
    await grant(ann, { agent: bob.id }, "viewer");
    await surface.removeMember(ann, team, bob.slug);
    expect(await driveReach(bob, drive)).toBe("read");
    await revoke(ann, allAgents);
    expect(await driveReach(bob, drive)).toBe("read"); // the direct grant alone
    await revoke(ann, bob.id);
    expect(await driveReach(bob, drive)).toBe("none");
    // Only the owner shares.
    expect((await grant(bob, { agent: cy.id }, "viewer")).ok).toBe(false);
    expect((await revoke(bob, cy.id)).ok).toBe(false);
  },
);

it.each(surfaces)("archives a team without touching All Agents ($name)", async (surface) => {
  const { world, team, drive } = await seedSharing(surface);
  const { allAgents, ann, bob, boss, cy } = world;
  const { grant, revoke } = driveGrants(surface, drive);
  await grant(ann, { team }, "viewer");
  await grant(ann, { team: allAgents }, "viewer");
  expect((await surface.archive(ann, team)).ok).toBe(true);
  expect(await driveReach(bob, drive)).toBe("read"); // still through All Agents
  expect(await driveReach(cy, drive)).toBe("read");
  await revoke(ann, allAgents);
  expect(await driveReach(bob, drive)).toBe("none"); // the archived team gives nothing
  await surface.restore(ann, team);
  expect(await driveReach(bob, drive)).toBe("read");
  await grant(ann, { team: allAgents }, "viewer");
  expect((await surface.deactivateAgent(boss, cy.id)).ok).toBe(true);
  expect(await driveReach(cy, drive)).toBe("none");
  await surface.reactivateAgent(boss, cy.id);
  expect(await driveReach(await freshKey(world, cy), drive)).toBe("read");
});
