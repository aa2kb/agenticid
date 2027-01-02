/**
 * Workspace search, written once and mounted twice: GET /v1/search for agent keys and GET /api/search for the console
 * (the signed-in person). Both call `runSearch`, so both choose the same sources and re-check the same access
 * . Every input has a CLI flag (`agenticid search`) and an MCP input.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { mountedRoute } from "../api/mounted-route";
import type { Mount } from "../api/mounted-route";
import { json } from "../api/route";
import type { ApiEnv } from "../api/route";
import { contextOf } from "../items/context-of";
import { runSearch } from "./engine";
import { searchPageSchema, searchQuery } from "./schemas";

/** The search route under `prefix`, for the callers that `identify` recognises. The audit event says which mount was asked. */
export function searchRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const via = prefix === "/v1" ? "api" : "console";
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest }).openapi(
    mountedRoute(
      { prefix, identify },
      {
        method: "get",
        path: "/search",
        tags: ["Search"],
        summary: "Search the workspace",
        description:
          "Finds drive files, mail, database rows, tasks, calendar events and agents by keyword and by meaning, only among what you may open right now. A number or code searched on its own must occur in the title or searchable text. Questions can match by meaning even when they include numbers. The server picks the sources: you never name an index. Every match is opened again with the same access check as its permanent link, so a revoked grant or a deleted item disappears on the next query. Pages are cursor-backed (`next`); the order is by relevance. Searches are recorded as an event (where and by whom) without the query or the results.",
        request: { query: searchQuery },
        responses: { 200: json(searchPageSchema, "A page of results") },
      },
    ),
    async (c) => {
      const query = c.req.valid("query");
      return c.json(await runSearch(contextOf(c), { ...query, via }), 200);
    },
  );
}
