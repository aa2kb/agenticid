import { latest } from "./latest";
import type { Sharing } from "./sharing";
import type { Stage } from "./stage";

const viewer = { role: "viewer" };
const owner = { role: "owner" };

/** Ownership passes from Ann to Bob and back; a database always keeps one owner. */
async function passOwnership(stage: Stage, { annGrant, bobGrant }: Sharing): Promise<void> {
  const { surface, world, id, run, orders } = stage;
  const { ann, bob } = world;
  await run("denied: last owner demoted", surface.updateGrant(ann, annGrant, viewer), "last_owner");
  await run("denied: last owner removed", surface.revoke(ann, annGrant), "last_owner");
  await run("grant owner to another", surface.updateGrant(ann, bobGrant, owner));
  await run("an owner steps down", surface.updateGrant(bob, annGrant, viewer));
  await run("grants after", surface.grants(bob, id));
  const change = { label: "Mine", updatedAt: await latest.table(stage) };
  await run(
    "denied: demoted owner changes tables",
    surface.updateTable(ann, orders, change),
    "forbidden",
  );
  await run("restore the owner", surface.updateGrant(bob, annGrant, owner));
}

/** What owners may do, and access through a team after an agent's own grant is revoked. */
export async function ownerSteps(stage: Stage, sharing: Sharing): Promise<void> {
  const { surface, world, id, run, crew } = stage;
  const { ann, bob } = world;
  const { row, comment, bobGrant } = sharing;
  await run("owner removes another's comment", surface.removeComment(ann, comment));
  await run("timeline after removal", surface.timeline(ann, row));
  await passOwnership(stage, sharing);
  const team = { team: crew, role: "commenter" };
  await run("grant commenter to a team", surface.grant(ann, id, team));
  await run("revoke", surface.revoke(ann, bobGrant));
  await run("revoke twice", surface.revoke(ann, bobGrant), "not_found");
  await run("access through the team remains", surface.timeline(bob, row));
}
