import type { FieldDef } from "@/lib/databases/fields";
import type { Row, Shown } from "@/lib/databases/types";
import type { Directory } from "./directory";
import { cellText, columnLabel, type Draft, toDraftValue, toValue } from "./values";

export type ConflictLine = { key: string; label: string; you: string; now: string };
type Shape = { labels: Record<string, Record<string, string>>; directory: Directory };

const shown = (field: FieldDef, value: Shown | undefined, shape: Shape): string => cellText(field, value ?? null, shape) || "empty";

/**
 * The fields both people changed, to different values: changed by the person (`changed`), changed since the form
 * started (`base` vs `latest`), and now holding something else than they typed. Fields only the other person changed
 * are not listed: saving the person's own fields leaves them as they are.
 */
export function conflictLines(fields: FieldDef[], changed: ReadonlySet<string>, draft: Draft, base: Row, latest: Row, shape: Shape): ConflictLine[] {
  const lines: ConflictLine[] = [];
  for (const field of fields) {
    if (!changed.has(field.key)) continue;
    // The other person left this field as the form started with it: nothing to decide here.
    if (toDraftValue(field, latest.data[field.key]) === toDraftValue(field, base.data[field.key])) continue;
    const typed = draft[field.key] ?? (field.type === "checkbox" ? false : "");
    if (typed === toDraftValue(field, latest.data[field.key])) continue;
    const value = toValue(field, typed) as Shown;
    lines.push({ key: field.key, label: columnLabel(field), you: shown(field, value, shape), now: shown(field, latest.data[field.key], shape) });
  }
  return lines;
}
