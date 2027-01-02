import type { FieldIn } from "./databases-surface";

/** The customers table, as the scenario and the navigation tests create it. */
export const CUSTOMER_FIELDS: readonly FieldIn[] = [
  { name: "name", type: "short_text", required: true },
  { name: "email", type: "email" },
];
