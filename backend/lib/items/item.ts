/** What opening an item answers: its title, details, parent and breadcrumbs, and what the asker may do with its discussion. */
import type { ItemKind } from "@/lib/items/item-kinds";

export type Crumb = { label: string; path: string; ref: string | null };
export type Detail = { label: string; value: string };
export type Area = "agents" | "org-chart" | "databases" | "drive" | "tasks" | "calendar" | "inbox";

export type ResolvedItem = {
  ref: string;
  kind: ItemKind;
  /** The last id of the ref. */
  id: string;
  title: string;
  /** One line under the title: the type and where it lives. */
  subtitle: string;
  /** What kind of item, for the badge: "Database row". */
  typeLabel: string;
  url: string;
  path: string;
  /** The console area that owns it (the sidebar highlights it). */
  area: Area;
  /** The same record in its own screen, when that screen can open it. */
  nativePath: string | null;
  parent: Crumb;
  breadcrumbs: Crumb[];
  details: Detail[];
  chips: Detail[];
  access: { read: true; comment: boolean };
};

/** What one kind knows about its item. `open-item.ts` adds the link fields and decides who may comment. */
export type KindItem = Omit<
  ResolvedItem,
  "ref" | "kind" | "id" | "url" | "path" | "typeLabel" | "access"
> & {
  comment: boolean;
  /** The text a search may show for this item right now, built from the fields that are allowed to be matched (rows only). */
  text?: string | undefined;
  rowUpdatedAt?: number | undefined;
};
