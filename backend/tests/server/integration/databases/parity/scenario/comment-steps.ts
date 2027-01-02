import { databaseOutput as output } from "../../../../../support/database-output";
import type { DatabaseItemPlace, TableItemPlace } from "../databases-surface";
import type { OrderRows } from "./row-steps";
import type { Stage } from "./stage";

/** Reading a row's timeline and writing on it. Returns the comment that stays. */
export async function commentSteps(stage: Stage, rows: OrderRows): Promise<string> {
  const { surface, world, id, run, orders } = stage;
  const { ann } = world;
  const first: TableItemPlace = [...orders, rows.first];
  await run("timeline", surface.timeline(ann, first));
  await run("timeline activity", surface.timeline(ann, first, { filter: "activity" }));
  await run("timeline of an archived row", surface.timeline(ann, [...orders, rows.archived]));
  const added = await run(
    "comment",
    surface.addComment(ann, first, { body: "Please ship on Monday" }),
  );
  const comment: DatabaseItemPlace = [id, output.comment(added).id];
  await run(
    "denied: blank comment",
    surface.addComment(ann, first, { body: "  " }),
    "invalid_value",
  );
  await run("comment get", surface.comment(ann, comment));
  await run("comment edit", surface.editComment(ann, comment, { body: "Please ship on Tuesday" }));
  await run("timeline comments", surface.timeline(ann, first, { filter: "comments" }));
  await run("timeline counts", surface.timeline(ann, first, { limit: 1 }));
  await run(
    "denied: unknown filter",
    surface.timeline(ann, first, { filter: "everything" }),
    "invalid_request",
  );
  await run(
    "denied: comment on an unknown row",
    surface.addComment(ann, [...orders, "rec_missing"], { body: "Hello" }),
    "not_found",
  );
  return comment[1];
}
