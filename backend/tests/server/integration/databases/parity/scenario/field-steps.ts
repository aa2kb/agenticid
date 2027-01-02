import { expect } from "vitest";

import { databaseOutput as output } from "../../../../../support/database-output";
import type { FieldIn, TableItemPlace } from "../databases-surface";
import { latest } from "./latest";
import type { Stage } from "./stage";

const CONTACT_EMAIL = "contact_email__email";

const REFUSED_FIELDS: readonly [step: string, field: FieldIn, code: string][] = [
  ["denied: name with the suffix", { name: CONTACT_EMAIL, type: "email" }, "invalid_field"],
  ["denied: name with another suffix", { name: "phone__text", type: "phone" }, "invalid_field"],
  ["denied: name in capitals", { name: "Contact", type: "email" }, "invalid_field"],
  ["denied: unknown type", { name: "thing", type: "uuid" }, "invalid_request"],
  ["denied: duplicate field", { name: "contact_email", type: "email" }, "name_taken"],
  ["denied: select without options", { name: "tier", type: "single_select" }, "invalid_field"],
];

const TIERS = [
  { key: "gold", label: "Gold" },
  { key: "basic", label: "Basic" },
];

const MORE_FIELDS: readonly [step: string, field: FieldIn][] = [
  [
    "add select field with options",
    { name: "tier", type: "single_select", settings: { options: TIERS } },
  ],
  ["add relation field", { name: "referrer", type: "relation", settings: { table: "customers" } }],
  ["add field with default", { name: "priority", type: "integer", default: 3, required: true }],
];

async function addFields({ surface, world: { ann }, run, orders }: Stage): Promise<void> {
  await run("fields", surface.fields(ann, orders));
  const contact = { name: "contact_email", type: "email", label: "Contact email" };
  const added = await run("add field", surface.addField(ann, orders, contact));
  expect(output.field(added).key).toBe(CONTACT_EMAIL);
  for (const [step, field, code] of REFUSED_FIELDS) {
    await run(step, surface.addField(ann, orders, field), code);
  }
  for (const [step, field] of MORE_FIELDS) {
    await run(step, surface.addField(ann, orders, field));
  }
}

async function relabelField(stage: Stage): Promise<void> {
  const { surface, world, run, orders } = stage;
  const { ann } = world;
  const email: TableItemPlace = [...orders, CONTACT_EMAIL];
  const updatedAt = await latest.field(stage, CONTACT_EMAIL);
  await run(
    "update field label",
    surface.updateField(ann, email, { label: "Email for orders", updatedAt }),
  );
  await run(
    "denied: update a field from a stale updatedAt",
    surface.updateField(ann, email, { label: "Stale label", updatedAt }),
    "version_conflict",
  );
  const kept = await run("the first field label remains", surface.field(ann, email));
  expect(output.field(kept).label).toBe("Email for orders");
  const renamed = { name: "billing__email", updatedAt: await latest.field(stage, CONTACT_EMAIL) };
  await run("denied: rename with __", surface.updateField(ann, email, renamed), "invalid_field");
}

/** Adding, reading and relabelling fields of an empty table. */
export async function fieldSteps(stage: Stage): Promise<void> {
  const { surface, world, run, orders } = stage;
  await addFields(stage);
  await run("field", surface.field(world.ann, [...orders, CONTACT_EMAIL]));
  await run(
    "denied: bare key as field",
    surface.field(world.ann, [...orders, "contact_email"]),
    "not_found",
  );
  await relabelField(stage);
}
