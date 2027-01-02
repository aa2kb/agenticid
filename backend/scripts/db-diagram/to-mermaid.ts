import { getTableName } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import type { PgTable } from "drizzle-orm/pg-core";

import { renderEntity } from "./render-entity.ts";

/** One line per foreign key of a table, from the table it points to. */
function renderRelations(table: PgTable): readonly string[] {
  const { name, foreignKeys } = getTableConfig(table);
  return foreignKeys.map((key) => {
    const { columns, foreignTable } = key.reference();
    const [column] = columns;
    if (!column) throw new Error(`${name} has a foreign key without a column`);
    const label = `${column.name}${column.notNull ? "" : " (optional)"}`;
    return `    ${getTableName(foreignTable)} ||--o{ ${name} : "${label}"`;
  });
}

/** Renders a Mermaid erDiagram for the given tables. */
export function toMermaid(tables: readonly PgTable[]): string {
  const relations = tables.flatMap((table) => renderRelations(table));
  const entities = tables.map((table) => renderEntity(table));
  return ["erDiagram", ...relations, "", ...entities].join("\n");
}
