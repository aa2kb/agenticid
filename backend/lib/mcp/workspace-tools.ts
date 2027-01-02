import { z } from "@hono/zod-openapi";

import { getAgent } from "../agents/get-agent";
import { keyContext } from "../items/key-context";
import { refOf } from "../items/ref-of";
import { resolveItem } from "../items/resolve";
import { runSearch } from "../search/engine";
import { itemReference, READ_TARGET } from "./input-parts";
import { readTool } from "./read-tool";
import { UNTRUSTED } from "./untrusted";

const QUERY_MAX = 400;
const SCOPE_MAX = 600;
const SEARCH_CURSOR_MAX = 300;
const RESULTS_MAX = 50;
const RESULTS_DEFAULT = 20;

const searchInput = z.strictObject({
  query: z
    .string()
    .min(1)
    .max(QUERY_MAX)
    .describe("What to look for: words or a short question. Matches by keyword and by meaning"),
  scope: z
    .string()
    .max(SCOPE_MAX)
    .optional()
    .describe(
      "Where: all (default), an area (drive, inbox, databases, tasks, calendar, agents) or the reference or permanent link of a drive, folder, database, table, task list, calendar or inbox",
    ),
  limit: z
    .number()
    .int()
    .min(1)
    .max(RESULTS_MAX)
    .default(RESULTS_DEFAULT)
    .describe("How many results, best first"),
  cursor: z
    .string()
    .max(SEARCH_CURSOR_MAX)
    .optional()
    .describe("The `next` value of the previous page of the same search"),
  ...READ_TARGET,
});

export const whoamiTool = readTool({
  name: "whoami",
  title: "Who am I",
  description: "Your own identity: name, mail address and what this key may do. Start here.",
  input: z.strictObject({}),
  run: async (actor) => ({
    data: { agent: await getAgent(actor, actor.agentId), scopes: actor.scopes },
  }),
});

export const searchTool = readTool({
  name: "search",
  title: "Search the workspace",
  description: `Finds drive files, mail, database rows, tasks, calendar events and agents by keyword and meaning, only among what you may open now. Each result has a title, a safe snippet, where it lives, its type, date and a permanent link. Results are best match first; pass \`next\` as cursor for more. The search is recorded as an event without your query. ${UNTRUSTED}`,
  input: searchInput,
  run: async (actor, { cursor, limit, query, scope }) => {
    const asked = { query, scope, limit, cursor, via: "mcp" } as const;
    return { data: await runSearch(keyContext(actor), asked), untrusted: true };
  },
});

export const resolveItemTool = readTool({
  name: "resolve_item",
  title: "Open an item by its link",
  description:
    "Opens any workspace item from its reference or permanent link: title, details, current parent, breadcrumbs and whether you may comment. A link never grants access: an item you may not open answers not found.",
  input: z.strictObject({ ref: itemReference, ...READ_TARGET }),
  run: async (actor, { ref }) => ({
    data: { item: await resolveItem(keyContext(actor), refOf(ref)) },
  }),
});
