import { z } from "zod";

import { databaseOutput as output } from "../../../../../support/database-output";
import type { DatabaseItemPlace, TableItemPlace } from "../databases-surface";
import { latest } from "./latest";
import type { Sharing } from "./sharing";
import type { Stage } from "./stage";

/** Shares the database with Bob as a viewer, after every refusal. Returns Ann's and Bob's grants. */
async function shareWithBob(stage: Stage): Promise<Pick<Sharing, "annGrant" | "bobGrant">> {
  const { surface, world, id, run } = stage;
  const { ann, bob } = world;
  const grants = output.grants(await run("grants", surface.grants(ann, id)));
  const annGrant = z.string().parse(grants.find(({ subject }) => subject.id === ann.id)?.id);
  await run("candidates", surface.candidates(ann, id));
  await run(
    "denied: grant to an unknown agent",
    surface.grant(ann, id, { agent: "ag_missing_agent_x", role: "viewer" }),
    "invalid_subject",
  );
  await run(
    "denied: unknown role",
    surface.grant(ann, id, { agent: bob.id, role: "admin" }),
    "invalid_request",
  );
  await run(
    "denied: a stranger shares",
    surface.grant(bob, id, { agent: bob.id, role: "owner" }),
    "not_found",
  );
  const viewer = { agent: bob.id, role: "viewer" };
  const bobGrant = output.grant(await run("grant viewer", surface.grant(ann, id, viewer))).id;
  return { annGrant: [id, annGrant], bobGrant: [id, bobGrant] };
}

async function refuseChangesToRows(stage: Stage, row: TableItemPlace): Promise<void> {
  const { surface, world, run, orders } = stage;
  const { bob } = world;
  const data = { units__integer: 9 };
  await run("denied: viewer adds a row", surface.addRow(bob, orders, data), "forbidden");
  const change = { data, version: await latest.row(stage, row[2]) };
  await run("denied: viewer updates a row", surface.updateRow(bob, row, change), "forbidden");
  await run("denied: viewer archives a row", surface.archiveRow(bob, row), "forbidden");
  await run("denied: viewer comments", surface.addComment(bob, row, { body: "Hi" }), "forbidden");
}

async function refuseOtherChanges(stage: Stage, comment: DatabaseItemPlace): Promise<void> {
  const { surface, world, id, run, orders } = stage;
  const { bob } = world;
  await run(
    "denied: viewer adds a table",
    surface.createTable(bob, id, { key: "extra" }),
    "forbidden",
  );
  await run(
    "denied: viewer adds a field",
    surface.addField(bob, orders, { name: "extra", type: "short_text" }),
    "forbidden",
  );
  await run("denied: viewer renames", surface.update(bob, id, { name: "Mine" }), "forbidden");
  await run("denied: viewer lists grants", surface.grants(bob, id), "forbidden");
  await run("denied: viewer opens candidates", surface.candidates(bob, id), "forbidden");
  await run("denied: viewer archives the database", surface.archive(bob, id), "forbidden");
  await run("denied: viewer removes a comment", surface.removeComment(bob, comment), "forbidden");
}

/** Sharing with an agent as a viewer, who reads everything and changes nothing. */
export async function viewerSteps(
  stage: Stage,
  on: Pick<Sharing, "row" | "comment">,
): Promise<Sharing> {
  const { surface, world, run, orders } = stage;
  const grants = await shareWithBob(stage);
  const page = { sort: "units__integer", limit: 2 };
  await run("viewer reads", surface.rows(world.bob, orders, page));
  await run("viewer reads the timeline", surface.timeline(world.bob, on.row));
  await refuseChangesToRows(stage, on.row);
  await refuseOtherChanges(stage, on.comment);
  return { ...on, ...grants };
}
