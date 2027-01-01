/**
 * Workspace search , the one function every interface calls.
 *
 * 1. Scope: the server decides what to search from the asker's identity and the scope asked for. A scope the asker cannot open
 *    and one that does not exist give the same 404.
 * 2. Narrowing BEFORE retrieval: only the indexes whose source the asker can currently open are queried (their drives, databases
 *    and the workspace's records); a caller never names an instance.
 * 3. Retrieval: instances are queried in batches of at most 10 (Cloudflare's limit for one native request); the batches are merged
 *    and deduplicated by permanent ref into one ranked list.
 * 4. Re-check AFTER retrieval: every match is opened again with the same resolver as a permanent link (current workspace, item and
 *    field access). A match that does not open is dropped silently, so a revocation or a deletion works on the next query even
 *    while an index is still catching up. Titles, snippets, parents and links come only from that fresh read.
 */
import { logger } from "void/log";

import { readOnly } from "@/server/cutover";

import type { ItemContext } from "../items/context";
import { logFailure } from "../log-failure";
import { askedSearch } from "./asked-search";
import { searchCursor } from "./cursor";
import { eligibleIndexes } from "./eligible-indexes";
import { fingerprint } from "./fingerprint";
import { recordSearch } from "./record-search";
import { resolveScope } from "./resolve-scope";
import { retrieve } from "./retrieve";
import type { SearchPage, SearchRequest } from "./search-page";
import { validResults } from "./valid-results";

/** Searches what the asker may open now and answers one page of it. */
export async function runSearch(ctx: ItemContext, request: SearchRequest): Promise<SearchPage> {
  const started = Date.now();
  const { query, limit, ...asked } = askedSearch(request);
  const scope = await resolveScope(ctx, asked.scope);
  const print = await fingerprint(ctx, scope, query);
  const offset = searchCursor.offset(request.cursor, print);

  const eligible = await eligibleIndexes(ctx, scope);
  const prepared = Date.now();
  const { workspaceId } = ctx;
  const { candidates, aiMs } = await retrieve({ workspaceId, scope, query }, eligible);
  const retrieved = Date.now();
  const { results, next } = await validResults(ctx, candidates, { scope, query, offset, limit });
  const verified = Date.now();

  if (!readOnly() && !request.cursor) {
    await recordSearch(ctx, scope, request.via).catch(
      logFailure("Search activity was not recorded", "error"),
    );
  }
  if (request.via === "console") {
    logger.info("Search timing", {
      event: "search_timing",
      prepareMs: prepared - started,
      retrieveMs: retrieved - prepared,
      aiMs,
      verifyMs: verified - retrieved,
      auditMs: Date.now() - verified,
    });
  }
  return {
    query,
    scope: { value: scope.value, label: scope.label },
    results,
    next: next === null ? null : searchCursor.at(next, print),
  };
}
