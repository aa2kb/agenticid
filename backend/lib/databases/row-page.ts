import type { ApiRow } from "./present-row";

export type RowQuery = {
  limit?: number | undefined;
  cursor?: string | undefined;
  q?: string | undefined;
  sort?: string | undefined;
  filter?: string[] | undefined;
  fields?: string[] | undefined;
  archived?: boolean | undefined;
  ids?: string[] | undefined;
};
/** For each relation field, the label of every row it points at, by row id. */
export type RowLabels = Record<string, Record<string, string>>;
export type RowPage = {
  rows: ApiRow[];
  next: string | null;
  total: number | null;
  labels: RowLabels;
};
