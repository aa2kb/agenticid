/**
 * Workspace search, written once and mounted twice: GET /v1/search for agent keys and GET /api/search for the console
 * (the signed-in person). Both call `runSearch`, so both choose the same sources and re-check the same access
 * . Every input has a CLI flag (`agenticid search`) and an MCP input.
 */
import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { MiddlewareHandler } from "hono";

import { invalidRequest } from "../api/invalid";
import { json, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { contextOf } from "../items/routes";
import { runSearch } from "./engine";

export const searchQuery = z.object({
  query: z.string().min(1).max(400).openapi({
    description:
      "What to look for: words or a short question. Matches by keyword and by meaning. A typed `in:<scope>` works as well as `scope`",
    example: "invoice from March",
  }),
  scope: z.string().max(600).optional().openapi({
    description:
      "Where to look: `all` (default, every source you may open now), an area (`drive`, `inbox`, `databases`, `tasks`, `calendar`, `agents`) or the reference or permanent link of a drive, folder, database, table, task list, calendar or inbox. A location you may not open and one that does not exist give the same 404",
    example: "drive",
  }),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .openapi({ description: "At most 50; default 20" }),
  cursor: z
    .string()
    .max(300)
    .optional()
    .openapi({ description: "`next` from the previous page of the same search" }),
});

const pathPart = z.object({ label: z.string(), ref: z.string().nullable(), path: z.string() });

export const resultSchema = z
  .object({
    ref: z.string().openapi({ description: "The item's permanent reference" }),
    kind: z.string(),
    typeLabel: z.string(),
    title: z.string(),
    snippet: z.string().openapi({
      description: "A short text from the item, read again at query time and safe to show",
    }),
    path: z
      .array(pathPart)
      .openapi({ description: "Where it lives now (only places you may open), outermost first" }),
    date: z.string().nullable().openapi({ description: "When the item last changed, when known" }),
    url: z.string().openapi({ description: "The permanent link" }),
    link: z.string().openapi({ description: "The console path of the permanent link" }),
  })
  .openapi("SearchResult");

export const searchPageSchema = z
  .object({
    query: z.string(),
    scope: z.object({ value: z.string(), label: z.string() }),
    results: z
      .array(resultSchema)
      .openapi({ description: "Best match first. A match you may no longer open is never listed" }),
    next: z
      .string()
      .nullable()
      .openapi({ description: "Pass as `cursor` for the next page; null on the last page" }),
  })
  .openapi("SearchPage");

export function searchRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
  via: "console" | "api",
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest }).openapi(
    route({
      method: "get",
      path: `${prefix}/search`,
      tags: ["Search"],
      summary: "Search the workspace",
      description:
        "Finds drive files, mail, database rows, tasks, calendar events and agents by keyword and by meaning, only among what you may open right now. A number or code searched on its own must occur in the title or searchable text. Questions can match by meaning even when they include numbers. The server picks the sources: you never name an index. Every match is opened again with the same access check as its permanent link, so a revoked grant or a deleted item disappears on the next query. Pages are cursor-backed (`next`); the order is by relevance. Searches are recorded as an event (where and by whom) without the query or the results.",
      request: { query: searchQuery },
      responses: { 200: json(searchPageSchema, "A page of results") },
    }),
    async (c) => {
      const q = c.req.valid("query");
      return c.json(
        await runSearch(contextOf(c), {
          query: q.query,
          scope: q.scope,
          limit: q.limit,
          cursor: q.cursor,
          via: via === "console" ? "console" : "api",
        }),
        200,
      );
    },
  );
}
