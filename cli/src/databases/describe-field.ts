import type { DatabaseField } from "@/lib/api/operations";

import { drawCard } from "../output/draw-card";

/** Describes a field for a person. */
export function describeField(field: DatabaseField): string {
  return drawCard({
    heading: field.key,
    fields: [
      ["Name", field.name],
      ["Type", field.type],
      ["Label", field.label],
      ["Required", field.required ? "yes" : "no"],
      ["Default", String(field.default ?? "none")],
      ["Settings", JSON.stringify(field.settings)],
      ["Updated-at", field.updatedAt],
      ["Archived", field.archived ? "yes" : undefined],
    ],
  });
}
