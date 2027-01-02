import { expect } from "vitest";

import { databaseOutput as output } from "../../../../../support/database-output";
import type { DatabaseItemPlace } from "../databases-surface";
import { latest } from "./latest";
import type { Stage } from "./stage";

/** Shares the database with the whole workspace, as viewers. Returns the grant. */
async function grantEveryone(stage: Stage): Promise<DatabaseItemPlace> {
  const { surface, world, id, run, orders } = stage;
  const { ann, bob, cy, workspaceId } = world;
  await run("denied: a team commenter lists grants", surface.grants(bob, id), "forbidden");
  await run("a stranger cannot open it yet", surface.get(cy, id), "not_found");
  const viewer = { workspace: workspaceId, role: "viewer" };
  const everyone = output.grant(
    await run("grant the whole workspace", surface.grant(ann, id, viewer)),
  );
  expect(everyone.subject).toMatchObject({ type: "workspace", id: workspaceId });
  await run("every agent now opens it", surface.get(cy, id));
  const change = { label: "Mine", updatedAt: await latest.table(stage) };
  await run(
    "denied: the workspace grant is only a viewer",
    surface.updateTable(cy, orders, change),
    "forbidden",
  );
  return [id, everyone.id];
}

/** Sharing with the whole workspace, and revoking that and Eve's grant. */
export async function everyoneSteps(stage: Stage, eveGrant: DatabaseItemPlace): Promise<void> {
  const { surface, world, id, run } = stage;
  const { ann, cy } = world;
  const everyone = await grantEveryone(stage);
  const grants = output.grants(
    await run("grants with people and the workspace", surface.grants(ann, id)),
  );
  const subjects = grants.map((grant) => grant.subject.type).toSorted();
  expect(subjects).toEqual(["agent", "team", "user", "user", "workspace"]);
  await run("change the workspace role", surface.updateGrant(ann, everyone, { role: "commenter" }));
  await run("revoke a person", surface.revoke(ann, eveGrant));
  await run("revoke the workspace", surface.revoke(ann, everyone));
  await run("a stranger loses it again", surface.get(cy, id), "not_found");
  await run("grants after revoking", surface.grants(ann, id));
}
