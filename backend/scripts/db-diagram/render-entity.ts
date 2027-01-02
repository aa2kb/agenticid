import { getTableConfig } from "drizzle-orm/pg-core";
import type { PgTable } from "drizzle-orm/pg-core";

type TableConfig = ReturnType<typeof getTableConfig>;
type Column = TableConfig["columns"][number];

/** True when an index keeps this one column unique. */
function hasUniqueIndex({ indexes }: TableConfig, name: string): boolean {
  return indexes.some(({ config }) => {
    const [only, ...others] = config.columns;
    const isOnlyColumn = only !== undefined && "name" in only && only.name === name;
    return config.unique && others.length === 0 && isOnlyColumn;
  });
}

/** Key markers for one column: PK, FK, UK. */
function listKeys(table: TableConfig, { name, primary, isUnique }: Column): readonly string[] {
  const hasName = (column: { name: string }): boolean => column.name === name;
  const isComposite = table.primaryKeys.some((key) => key.columns.some(hasName));
  const isForeign = table.foreignKeys.some((key) => key.reference().columns.some(hasName));
  const isOnlyUnique = !primary && (isUnique || hasUniqueIndex(table, name));
  return [
    ...(primary || isComposite ? ["PK"] : []),
    ...(isForeign ? ["FK"] : []),
    ...(isOnlyUnique ? ["UK"] : []),
  ];
}

function renderColumn(table: TableConfig, column: Column): string {
  const type = column.getSQLType().replace(/ .*$/su, "").toLowerCase();
  const keys = listKeys(table, column).join(", ");
  const note = column.notNull ? "" : ' "nullable"';
  return `        ${type} ${column.name}${keys ? ` ${keys}` : ""}${note}`;
}

/** One Mermaid entity block. */
export function renderEntity(table: PgTable): string {
  const config = getTableConfig(table);
  const rows = config.columns.map((column) => renderColumn(config, column));
  return [`    ${config.name} {`, ...rows, "    }"].join("\n");
}
