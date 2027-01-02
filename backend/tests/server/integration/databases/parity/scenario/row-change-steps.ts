import { expect } from "vitest";

import { databaseOutput as output } from "../../../../../support/database-output";
import type { TableItemPlace } from "../databases-surface";
import { latest } from "./latest";
import type { OrderRows } from "./row-steps";
import type { Stage } from "./stage";

async function updateRow(stage: Stage, first: string): Promise<void> {
  const { surface, world, run, orders } = stage;
  const { ann } = world;
  const place: TableItemPlace = [...orders, first];
  const version = async (): Promise<number> => latest.row(stage, first);
  expect(output.row(await run("row", surface.row(ann, place))).version).toBe(1);
  const revised = { units__integer: 6, note__text: "revised" };
  await run("update row", surface.updateRow(ann, place, { data: revised, version: 1 }));
  await run(
    "denied: stale version",
    surface.updateRow(ann, place, { data: { units__integer: 7 }, version: 1 }),
    "version_conflict",
  );
  const emptied = { units__integer: 7, note__text: null };
  await run(
    "update row from the version just read",
    surface.updateRow(ann, place, { data: emptied, version: await version() }),
  );
  const unset = { shipped__checkbox: null };
  await run(
    "update row empties a value",
    surface.updateRow(ann, place, { data: unset, version: await version() }),
  );
  const wrong = { total__decimal: "12,5" };
  await run(
    "denied: update with a wrong value",
    surface.updateRow(ann, place, { data: wrong, version: await version() }),
    "invalid_value",
  );
}

/** Two clients read the same version: the first update wins, the second is refused and the first value remains. */
async function updateFromTwoClients(stage: Stage, first: string): Promise<void> {
  const { surface, world, run, orders } = stage;
  const place: TableItemPlace = [...orders, first];
  const version = await latest.row(stage, first);
  await run(
    "first client updates",
    surface.updateRow(world.ann, place, { data: { units__integer: 30 }, version }),
  );
  await run(
    "denied: second client updates from the same stale version",
    surface.updateRow(world.ann, place, { data: { units__integer: 31 }, version }),
    "version_conflict",
  );
  const kept = output.row(await run("the first value remains", surface.row(world.ann, place)));
  expect(kept.data.units__integer).toBe(30);
  expect(kept.version).toBe(version + 1);
}

async function archiveRow(stage: Stage, archived: string): Promise<void> {
  const { surface, world, run, orders } = stage;
  const { ann } = world;
  const place: TableItemPlace = [...orders, archived];
  await run("denied: unknown row", surface.row(ann, [...orders, "rec_missing"]), "not_found");
  await run("archive row", surface.archiveRow(ann, place));
  await run("rows after archive", surface.rows(ann, orders, { sort: "units__integer" }));
  await run("archived rows", surface.rows(ann, orders, { archived: true }));
  const change = { data: { units__integer: 2 }, version: await latest.row(stage, archived) };
  await run(
    "denied: update an archived row",
    surface.updateRow(ann, place, change),
    "row_archived",
  );
}

/** Updating rows from fresh and stale versions, and archiving one. */
export async function rowChangeSteps(stage: Stage, rows: OrderRows): Promise<void> {
  await updateRow(stage, rows.first);
  await updateFromTwoClients(stage, rows.first);
  await archiveRow(stage, rows.archived);
}
