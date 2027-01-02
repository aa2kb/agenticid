import { databaseOutput as output } from "../../../../../support/database-output";
import type { DatabaseItemPlace, TableItemPlace } from "../databases-surface";
import type { Sharing } from "./sharing";
import type { Stage } from "./stage";

async function commenterSteps(stage: Stage, { row, comment, bobGrant }: Sharing): Promise<void> {
  const { surface, world, id, run, orders } = stage;
  const { ann, bob } = world;
  await run("grant commenter", surface.updateGrant(ann, bobGrant, { role: "commenter" }));
  const added = await run("commenter comments", surface.addComment(bob, row, { body: "Noted" }));
  const own: DatabaseItemPlace = [id, output.comment(added).id];
  await run(
    "denied: commenter edits another's comment",
    surface.editComment(bob, comment, { body: "Hijack" }),
    "forbidden",
  );
  await run(
    "denied: commenter removes another's comment",
    surface.removeComment(bob, comment),
    "forbidden",
  );
  await run(
    "denied: commenter adds a row",
    surface.addRow(bob, orders, { units__integer: 9 }),
    "forbidden",
  );
  await run("commenter edits own comment", surface.editComment(bob, own, { body: "Noted twice" }));
  await run("commenter removes own comment", surface.removeComment(bob, own));
  await run("removed comment is gone", surface.comment(bob, own), "not_found");
}

async function editorSteps(stage: Stage, { bobGrant }: Sharing): Promise<void> {
  const { surface, world, run, orders } = stage;
  const { ann, bob } = world;
  await run("grant editor", surface.updateGrant(ann, bobGrant, { role: "editor" }));
  const data = { units__integer: 9, note__text: "by bob" };
  const added = output.row(await run("editor adds a row", surface.addRow(bob, orders, data)));
  const row: TableItemPlace = [...orders, added.id];
  const change = { data: { units__integer: 10 }, version: added.version };
  await run("editor updates a row", surface.updateRow(bob, row, change));
  await run("editor archives a row", surface.archiveRow(bob, row));
  await run(
    "denied: editor adds a field",
    surface.addField(bob, orders, { name: "extra", type: "short_text" }),
    "forbidden",
  );
  await run("denied: editor archives a table", surface.archiveTable(bob, orders), "forbidden");
  await run(
    "denied: editor changes the grants",
    surface.updateGrant(bob, bobGrant, { role: "owner" }),
    "forbidden",
  );
}

/** What Bob may do as a commenter and then as an editor. */
export async function commenterEditorSteps(stage: Stage, sharing: Sharing): Promise<void> {
  await commenterSteps(stage, sharing);
  await editorSteps(stage, sharing);
}
