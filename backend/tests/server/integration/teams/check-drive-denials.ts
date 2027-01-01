import { expect } from "vitest";

import { api, cli } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { sharedDrive } from "./shared-drive";

type ForeignResources = { drive: string; team: string; agentId: string };

/** Check that a foreign drive and foreign grant subjects are unavailable across workspaces. */
export async function checkDriveDenials(
  mine: World,
  { drive, team, agentId }: ForeignResources,
): Promise<void> {
  // Drives: not visible, not shareable with the other workspace's team or agents, not even by an admin.
  expect((await api(mine.boss, "GET", `/v1/drives/${drive}/nodes`)).status).toBe(404);
  expect(
    (
      await api(mine.ann, "PUT", `/v1/drives/${drive}/grants`, {
        subjectType: "team",
        subjectId: team,
        role: "viewer",
      })
    ).status,
  ).toBe(404);
  const own = await sharedDrive(mine.ann, "Mine");
  expect(
    (
      await api(mine.ann, "PUT", `/v1/drives/${own}/grants`, {
        subjectType: "team",
        subjectId: team,
        role: "viewer",
      })
    ).ok,
  ).toBe(false);
  expect(
    (
      await api(mine.ann, "PUT", `/v1/drives/${own}/grants`, {
        subjectType: "agent",
        subjectId: agentId,
        role: "viewer",
      })
    ).ok,
  ).toBe(false);
  expect(
    JSON.stringify((await api(mine.ann, "GET", `/v1/drives/${own}/candidates`)).data),
  ).not.toContain("Theirs");
  await checkCliDenials(mine, agentId, { own, drive });
}

async function checkCliDenials(
  mine: World,
  agentId: string,
  { own, drive }: { own: string; drive: string },
): Promise<void> {
  // The CLI answers the same.
  expect((await cli(mine.boss, "drive", "ls", drive)).ok).toBe(false);
  expect(
    (await cli(mine.ann, "drive", "grants", "set", own, "--agent", agentId, "--role", "viewer")).ok,
  ).toBe(false);
}
