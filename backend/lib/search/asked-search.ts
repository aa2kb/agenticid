import { ApiProblemError } from "../api/problem";
import type { SearchRequest } from "./search-page";
import { splitQuery } from "./split-query";

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const QUERY_MAX = 200;

/** What a request asks for: the words, the scope (its own, else the typed one) and the page size. Refuses an empty or too long query. */
export function askedSearch(request: SearchRequest): {
  query: string;
  scope: string;
  limit: number;
} {
  const { query, typed } = splitQuery(request.query);
  if (!query) throw new ApiProblemError(400, "invalid_request", "Type something to search for");
  if (request.query.length > QUERY_MAX * 2) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      `A search can be up to ${QUERY_MAX} characters`,
    );
  }
  return {
    query: query.slice(0, QUERY_MAX),
    scope: request.scope?.trim() ? request.scope : (typed ?? "all"),
    limit: Math.min(Math.max(Math.floor(request.limit ?? DEFAULT_LIMIT), 1), MAX_LIMIT),
  };
}
