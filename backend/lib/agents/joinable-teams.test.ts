import { agentTeams } from "@schema";
import { expect, it, vi } from "vitest";
import { db } from "void/db";

import { newWorld } from "../../tests/support/new-world";
import { refusal } from "../../tests/support/refusal";
import { ensureAllAgents } from "../teams/ensure-all-agents";
import { joinableTeams } from "./joinable-teams";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

it("joins each custom team once and refuses unknown, foreign and archived teams", async () => {
  const { workspaceId, allAgents, suffix } = await newWorld();
  const other = await newWorld();
  await ensureAllAgents(workspaceId);
  await ensureAllAgents(other.workspaceId);
  const at = new Date();
  const team = { workspaceId, createdAt: at, updatedAt: at };
  const [open, old] = [`tm_open_${suffix}`, `tm_old_${suffix}`];
  await db.insert(agentTeams).values([
    { ...team, id: open, name: "Open", nameKey: "open" },
    { ...team, id: old, name: "Old", nameKey: "old", status: "archived" },
  ]);
  await expect(joinableTeams(workspaceId, [open, allAgents, open])).resolves.toEqual([open]);
  for (const id of ["tm_nobody", other.allAgents]) {
    expect(await refusal(joinableTeams(workspaceId, [open, id]))).toMatchObject({
      status: 422,
      code: "invalid_team",
      message: `teamIds: ${id} is not a team of this workspace`,
    });
  }
  expect(await refusal(joinableTeams(workspaceId, [old]))).toMatchObject({
    status: 422,
    code: "team_archived",
    message: `teamIds: ${old} is archived; restore it first`,
  });
});
