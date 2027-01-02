export const MAX_QUERY_CHARS = 100;

/** The search text as it is used: trimmed and capped. */
export const searchText = (query: string | undefined): string =>
  (query ?? "").trim().slice(0, MAX_QUERY_CHARS);
