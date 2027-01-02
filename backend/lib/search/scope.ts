import type { ItemKind } from "@/lib/items/item-kinds";

/** Where one search looks. */
export type Scope = {
  value: string;
  label: string;
  /** Which kinds of index to read. */
  drive: boolean;
  records: boolean;
  tables: boolean;
  /** A location: matches must be inside it (checked on the fresh breadcrumbs). */
  inside: string | null;
  /** Only these item kinds (an area), when set. */
  kinds: ReadonlySet<ItemKind> | null;
  recordKinds: readonly string[] | null;
  /** Narrower index choices for a location. */
  driveId?: string | undefined;
  databaseId?: string | undefined;
  tableKey?: string | undefined;
};
