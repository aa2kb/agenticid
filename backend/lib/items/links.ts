/**
 * The permanent link and the parent of every item the API reads: each item in a GET answer carries `url` (its permanent
 * link) and `parent` (`{ ref, url }`, where it lives today). One place adds them, so the console API, the public API, the CLI
 * and MCP all show the same fields. The parent comes from ids already in the answer; it is never looked up again, so a link
 * field costs no query.
 */
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";

import { isRecord } from "@/lib/is-record";
import { ITEM_PATH } from "@/lib/items/refs";

import type { ApiEnv } from "../api/route";
import { jsonBody } from "../json-body";
import { addLinks } from "./add-links";

/** Only successful JSON reads get links; the item links API already answers with its own. */
function takesLinks({ req, res }: Context<ApiEnv>): boolean {
  const json = res.headers.get("content-type")?.includes("application/json") ?? false;
  const own = req.path.includes(ITEM_PATH) || req.path.includes("/items/");
  return req.method === "GET" && res.status === 200 && json && !own;
}

/** Mounted on every feature route: reads a successful JSON answer and adds `url` and `parent` to the items in it. */
export const linkResponses = createMiddleware<ApiEnv>(async (c, next) => {
  await next();
  if (!takesLinks(c)) return;
  const answer = await jsonBody(c.res.clone());
  if (!isRecord(answer)) return;
  // A refused or public answer has no actor, whatever the type of the context says.
  const { actor }: Partial<ApiEnv["Variables"]> = c.var;
  const linked = addLinks(c.req.path, answer, actor?.readAgentId ?? actor?.agentId ?? null);
  const headers = new Headers(c.res.headers);
  headers.delete("content-length");
  c.res = Response.json(linked, { status: 200, headers });
});
