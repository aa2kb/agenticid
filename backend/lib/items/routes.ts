/**
 * The item links and comments API, written once and mounted twice: /v1/items… for agent keys and /api/items… for the
 * console (the signed-in person). Both call the same services, so both enforce the same access. Every operation has a
 * command in the `agenticid` CLI and a tool in the MCP server.
 */
import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import { mountedRoute } from "../api/mounted-route";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { addComment } from "./comments/add-comment";
import { deleteComment } from "./comments/delete-comment";
import { listComments } from "./comments/list-comments";
import { updateComment } from "./comments/update-comment";
import { contextOf } from "./context-of";
import { ADD_COMMENT, EDIT_COMMENT, LIST_COMMENTS, OPEN_ITEM, REMOVE_COMMENT } from "./operations";
import { refOf } from "./ref-of";
import { resolveItem } from "./resolve";

/** The item routes of one mount. */
export function itemRoutes(
  prefix: Mount["prefix"],
  identify: Mount["identify"],
): OpenAPIHono<ApiEnv> {
  const mount = { prefix, identify };
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, OPEN_ITEM), async (c) => {
      const ctx = contextOf(c);
      const item = await resolveItem(ctx, refOf(c.req.valid("query").ref));
      return c.json({ item }, 200);
    })
    .openapi(mountedRoute(mount, LIST_COMMENTS), async (c) => {
      const ctx = contextOf(c);
      const { ref, ...query } = c.req.valid("query");
      return c.json(await listComments(ctx, refOf(ref), query), 200);
    })
    .openapi(mountedRoute(mount, ADD_COMMENT), async (c) => {
      const ctx = contextOf(c);
      const { ref, ...text } = c.req.valid("json");
      return c.json({ comment: await addComment(ctx, refOf(ref), text) }, 201);
    })
    .openapi(mountedRoute(mount, EDIT_COMMENT), async (c) => {
      const { commentId } = c.req.valid("param");
      const comment = await updateComment(contextOf(c), commentId, c.req.valid("json"));
      return c.json({ comment }, 200);
    })
    .openapi(mountedRoute(mount, REMOVE_COMMENT), async (c) => {
      const { commentId } = c.req.valid("param");
      const { ref } = c.req.valid("query");
      return c.json(await deleteComment(contextOf(c), commentId, ref), 200);
    });
}
