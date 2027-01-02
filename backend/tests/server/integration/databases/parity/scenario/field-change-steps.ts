import type { TableItemPlace } from "../databases-surface";
import { latest } from "./latest";
import type { Stage } from "./stage";

const CONTACT_EMAIL = "contact_email__email";
const BILLING_EMAIL = "billing_email__email";

async function changeTypes(stage: Stage): Promise<void> {
  const { surface, world, run, orders } = stage;
  const note: TableItemPlace = [...orders, "note__text"];
  const region = { name: "region", type: "short_text", required: true };
  await run(
    "denied: required field without default on a table with rows",
    surface.addField(world.ann, orders, region),
    "field_needs_default",
  );
  const decimal = { type: "decimal", settings: { precision: 10, scale: 2 }, preview: true };
  await run(
    "update field: preview a type change",
    surface.updateField(world.ann, [...orders, "units__integer"], decimal),
  );
  await run(
    "update field: preview that cannot convert",
    surface.updateField(world.ann, note, { type: "integer", preview: true }),
  );
  const updatedAt = await latest.field(stage, "note__text");
  await run(
    "denied: type change that cannot convert",
    surface.updateField(world.ann, note, { type: "integer", updatedAt }),
    "incompatible_values",
  );
}

/** Changing the type and the name of fields of a table that has rows, and archiving one. */
export async function fieldChangeSteps(stage: Stage): Promise<void> {
  const { surface, world, id, run, orders } = stage;
  const { ann } = world;
  await changeTypes(stage);
  const renamed = { name: "billing_email", updatedAt: await latest.field(stage, CONTACT_EMAIL) };
  await run("update field: rename", surface.updateField(ann, [...orders, CONTACT_EMAIL], renamed));
  const query = { sort: "units__integer", fields: [BILLING_EMAIL] };
  await run("rows after rename", surface.rows(ann, orders, query));
  await run("archive field", surface.archiveField(ann, [...orders, BILLING_EMAIL]));
  await run("fields without archived", surface.fields(ann, orders));
  await run("fields with archived", surface.fields(ann, orders, true));
  await run(
    "denied: archive a table another table points at",
    surface.archiveTable(ann, [id, "customers"]),
    "table_in_use",
  );
}
