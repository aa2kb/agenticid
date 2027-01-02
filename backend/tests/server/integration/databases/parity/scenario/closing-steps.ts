import type { Stage } from "./stage";

/** Measuring storage, then archiving the table and the database. */
export async function closingSteps(stage: Stage): Promise<void> {
  const { surface, world, id, run, customers, orders } = stage;
  const { ann } = world;
  await run("usage", surface.usage(ann, id));
  await run("usage measured again", surface.usage(ann, id, true));
  await run("archive table", surface.archiveTable(ann, orders));
  await run("overview after", surface.overview(ann, id));
  await run("archive database", surface.archive(ann, id));
  await run("denied: open an archived database", surface.get(ann, id), "not_found");
  await run(
    "denied: write to an archived database",
    surface.addRow(ann, customers, { name__text: "Late" }),
    "not_found",
  );
  await run("list archived", surface.list(ann, true));
  await run("list after archive", surface.list(ann));
}
