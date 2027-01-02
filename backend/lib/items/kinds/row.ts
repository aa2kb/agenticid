import { displayValue } from "@/lib/databases/display-value";
import { itemRef } from "@/lib/items/item-ref";

import { notFound } from "../../api/not-found";
import { can } from "../../databases/access";
import { searchableFields } from "../../search/searchable-fields";
import { AREA_CRUMBS } from "../area-crumbs";
import type { KindItem } from "../item";
import { itemCrumb } from "../item-crumb";
import type { OpenedRows, ReadRows } from "../open-rows";
import { queryText } from "../query-text";
import type { RowPlace } from "../row-place";
import { utcMinute } from "../utc-minute";

type Field = OpenedRows["t"]["fields"][number];

/** A database row: its first filled field is its title. */
export async function rowItem(read: ReadRows, place: RowPlace): Promise<KindItem> {
  const { d: database, t: table, rows, slug } = await read(place);
  const row = rows.get(place.rowId);
  if (!row) throw notFound();
  const fields = table.fields.filter((field) => !field.archived);
  const shown = ({ key, type, settings }: Field): string =>
    displayValue({ type, settings }, row.data[key] ?? null);
  const filled = (from: Field[]): string[] =>
    from.map((field) => shown(field)).filter((value) => value.trim());
  const databaseCrumb = itemCrumb(database.name, itemRef("database", database.id));
  const parent = itemCrumb(table.label, itemRef("table", database.id, table.key));
  const link = { agent: slug, database: database.id, table: table.key, row: row.id };
  return {
    title: filled(fields)[0] ?? row.id,
    subtitle: `Row in ${table.label}`,
    rowUpdatedAt: row.updatedAt,
    area: "databases",
    nativePath: `/databases${queryText(link)}`,
    parent,
    breadcrumbs: [AREA_CRUMBS.databases, databaseCrumb, parent],
    details: [
      ...fields.map((field) => ({ label: field.label, value: shown(field) || "—" })),
      { label: "Last updated", value: utcMinute(row.updatedAt) },
    ],
    chips: [
      { label: "table", value: table.label },
      { label: "database", value: database.name },
    ],
    comment: can.comment(database.role),
    // An archived row opens by its link but is not a search result: no text, so search skips it.
    text: row.archivedAt === null ? filled(searchableFields({ fields })).join(" · ") : undefined,
  };
}
