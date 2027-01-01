/** Drive: agent teams. */
import { agentTeamMembers, agentTeams } from "@schema";
import { expect, it as base, vi } from "vitest";
import { db, eq } from "void/db";

import { installMemoryDrive } from "../../../support/stores";
import { driveClient } from "./drive-client";
import type { Person, Workspace } from "./seed-drive-workspace";
import { seed } from "./seed-drive-workspace";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());

const { call, shared, grant, upload } = driveClient;
const now = new Date();
const it = base.extend("store", { auto: true }, () => installMemoryDrive());

async function team(workspace: Workspace, id: string, members: Person[]): Promise<void> {
  await db.insert(agentTeams).values({
    id,
    workspaceId: workspace.workspaceId,
    name: "Research team",
    nameKey: id,
    createdAt: now,
    updatedAt: now,
  });
  // Ann owns the team (a team has exactly one owner); a team the drive owner is not in cannot be picked.
  await db.insert(agentTeamMembers).values({
    workspaceId: workspace.workspaceId,
    teamId: id,
    agentId: workspace.ann.id,
    role: "owner",
    createdAt: now,
  });
  for (const member of members) {
    await db.insert(agentTeamMembers).values({
      workspaceId: workspace.workspaceId,
      teamId: id,
      agentId: member.id,
      createdAt: now,
    });
  }
}

it("gives every member the team's role by its stable id", async () => {
  const workspace = await seed();
  await team(workspace, `tm_research_${workspace.workspaceId}`, [workspace.bob, workspace.cy]);
  const id = await shared(workspace.ann);
  const file = (await upload(workspace.ann.key, id, { name: "a.txt", content: "hello" })).node;
  expect(
    (
      await grant(workspace.ann, id, {
        subjectId: `tm_research_${workspace.workspaceId}`,
        role: "viewer",
        subjectType: "team",
      })
    ).grant.subject,
  ).toMatchObject({
    type: "team",
    id: `tm_research_${workspace.workspaceId}`,
    name: "Research team",
  });
  for (const who of [workspace.bob, workspace.cy]) {
    expect((await call(who.key, `/v1/drives/${id}/files/${file.id}/content`)).status).toBe(200);
    expect((await upload(who.key, id, { name: `${who.slug}.txt`, content: "x" })).status).toBe(403);
  }
  // Renaming the team changes nothing: the grant points at the id.
  await db
    .update(agentTeams)
    .set({ name: "Renamed" })
    .where(eq(agentTeams.id, `tm_research_${workspace.workspaceId}`));
  expect((await call(workspace.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
  expect(
    (await call(workspace.ann.key, `/v1/drives/${id}/grants`)).roster.grants[0]?.subject.name,
  ).toBe("Renamed");
});

it("applies the highest of a direct and an inherited grant, and removing one leaves the other", async () => {
  const workspace = await seed();
  await team(workspace, `tm_a_${workspace.workspaceId}`, [workspace.bob]);
  const id = await shared(workspace.ann);
  const viaTeam = (
    await grant(workspace.ann, id, {
      subjectId: `tm_a_${workspace.workspaceId}`,
      role: "editor",
      subjectType: "team",
    })
  ).grant;
  const direct = (await grant(workspace.ann, id, { subjectId: workspace.bob.id, role: "viewer" }))
    .grant;
  const role = async (): Promise<string | undefined> =>
    (await call(workspace.bob.key, "/v1/drives")).drives.find((d) => d.id === id)?.role;
  expect(await role()).toBe("editor");
  expect((await upload(workspace.bob.key, id, { name: "b.txt", content: "x" })).status).toBe(201);
  expect(
    (await call(workspace.ann.key, `/v1/drives/${id}/grants/${viaTeam.id}`, { method: "DELETE" }))
      .status,
  ).toBe(200);
  expect(await role()).toBe("viewer");
  expect((await upload(workspace.bob.key, id, { name: "c.txt", content: "x" })).status).toBe(403);
  await grant(workspace.ann, id, {
    subjectId: `tm_a_${workspace.workspaceId}`,
    role: "editor",
    subjectType: "team",
  });
  expect(
    (await call(workspace.ann.key, `/v1/drives/${id}/grants/${direct.id}`, { method: "DELETE" }))
      .status,
  ).toBe(200);
  expect(await role()).toBe("editor");
});

it("ends access when the member leaves the team and ignores teams of other workspaces", async () => {
  const [workspace, other] = [await seed(), await seed()];
  await team(workspace, `tm_a_${workspace.workspaceId}`, [workspace.bob]);
  await db.insert(agentTeams).values({
    id: `tm_f_${other.workspaceId}`,
    workspaceId: other.workspaceId,
    name: "Foreign",
    nameKey: "foreign",
    createdAt: now,
    updatedAt: now,
  });
  const id = await shared(workspace.ann);
  expect(
    (
      await grant(workspace.ann, id, {
        subjectId: `tm_f_${other.workspaceId}`,
        role: "viewer",
        subjectType: "team",
      })
    ).status,
  ).toBe(422);
  await grant(workspace.ann, id, {
    subjectId: `tm_a_${workspace.workspaceId}`,
    role: "viewer",
    subjectType: "team",
  });
  expect((await call(workspace.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(200);
  await db.delete(agentTeamMembers).where(eq(agentTeamMembers.agentId, workspace.bob.id));
  expect((await call(workspace.bob.key, `/v1/drives/${id}/nodes`)).status).toBe(404);
  expect((await call(workspace.ann.key, `/v1/drives/${id}/candidates`)).candidates.teams).toEqual([
    {
      id: `tm_all_${workspace.workspaceId.slice(3)}`,
      name: "All Agents",
      kind: "all_agents",
      label: "All Agents (automatic: every active agent)",
    },
    {
      id: `tm_a_${workspace.workspaceId}`,
      name: "Research team",
      kind: "custom",
      label: "Research team",
    },
  ]);
});
