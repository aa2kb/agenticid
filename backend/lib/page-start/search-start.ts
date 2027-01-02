/** What the search screen opens with, read from its address (`?q=&in=`). */
export type SearchStart = { q: string; scope: string };

const MAX_QUERY_CHARS = 200;
const MAX_SCOPE_CHARS = 600;

/** The query and the scope of the address, cut to what a search takes. */
export const searchStart = ({ q: query, in: scope }: Record<string, string>): SearchStart => ({
  q: (query ?? "").slice(0, MAX_QUERY_CHARS),
  scope: (scope ?? "").slice(0, MAX_SCOPE_CHARS),
});
