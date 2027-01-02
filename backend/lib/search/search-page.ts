import type { ItemKind } from "@/lib/items/item-kinds";

export type SearchRequest = {
  query: string;
  scope?: string | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
  via: "console" | "api" | "mcp";
};

export type SearchResult = {
  ref: string;
  kind: ItemKind;
  typeLabel: string;
  title: string;
  snippet: string;
  /** Where it lives, outermost first, ending at its parent; only places the asker can open. */
  path: { label: string; ref: string | null; path: string }[];
  /** The ISO time of the item's last change, when known. */
  date: string | null;
  url: string;
  /** The in-app path of the permanent link. */
  link: string;
};

export type SearchPage = {
  query: string;
  scope: { value: string; label: string };
  results: SearchResult[];
  next: string | null;
};
