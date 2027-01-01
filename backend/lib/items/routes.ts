/**
 * The item links and comments API, written once and mounted twice: /v1/items… for agent keys and /api/items… for the
 * console (the signed-in person). Both call the same services, so both enforce the same access. Every operation has a
 * command in the `agenticid` CLI and a tool in the MCP server .
 */
import { OpenAPIHono, z } from "@hono/zod-openapi";
import type { Context, MiddlewareHandler } from "hono";

import { parseRef } from "@/lib/items/refs";
import type { ItemRef } from "@/lib/items/refs";

import { invalidRequest } from "../api/invalid";
import { ApiProblem } from "../api/problem";
import { body, json, routeWith } from "../api/route";
import type { ApiEnv } from "../api/route";
import { errorBody } from "../api/schemas";
import { callerForActor } from "../teams/caller";
import { addComment, deleteComment, listComments, updateComment } from "./comments";
import { consoleContext, keyContext } from "./context";
import type { ItemContext } from "./context";
import { resolveItem } from "./resolve";
import {
  commentInput,
  commentPatch,
  commentParam,
  commentSchema,
  commentsQuery,
  commentsSchema,
  itemSchema,
  refQuery,
  removeQuery,
} from "./schemas";

export function contextOf(c: Context<ApiEnv>): ItemContext {
  const actor = c.var.actor;
  const caller = c.var.caller ?? callerForActor(actor);
  return actor.userId ? consoleContext(actor, caller) : keyContext(actor, caller);
}

/** A ref or a permanent link as a ref, or a 400 that says what a ref looks like. */
export function refOf(text: string): ItemRef {
  const ref = parseRef(text);
  if (!ref) {
    throw new ApiProblem(
      400,
      "invalid_ref",
      "Not an item reference. Use kind/id, such as task/tk_… or row/<database>/<table>/<row>, or the item's permanent link",
    );
  }
  return ref;
}

const INVALID = {
  422: json(
    errorBody,
    "The comment is empty or too long, or replies to a comment of another item (`invalid_value`)",
  ),
};

export function itemRoutes(
  prefix: string,
  identify: MiddlewareHandler<ApiEnv>,
  documented: boolean,
): OpenAPIHono<ApiEnv> {
  const route = <const R extends Parameters<typeof routeWith>[2]>(r: R) =>
    routeWith(identify, documented, r);
  const p = (path: string): string => `${prefix}/items${path}`;
  const tags = ["Item links and comments"];

  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(
      route({
        method: "get",
        path: p("/resolve"),
        tags,
        summary: "Open an item from its reference or permanent link",
        description:
          "Returns the item's title, details, permanent `url`, current `parent` and `breadcrumbs`, and whether you may comment. The parent is read from today's data, so a link keeps working after a rename or a move. An item that does not exist and one you may not open give the same 404.",
        request: { query: refQuery },
        responses: { 200: json(z.object({ item: itemSchema }), "The item") },
      }),
      async (c) =>
        c.json({ item: await resolveItem(contextOf(c), refOf(c.req.valid("query").ref)) }, 200),
    )
    .openapi(
      route({
        method: "get",
        path: p("/comments"),
        tags,
        summary: "Comments and replies on an item",
        description:
          "Oldest first, 50 at a time (`limit` up to 100). A reply has `parentId`. A removed comment with replies stays as a placeholder (`removed: true`, no text). You read the discussion only when you may open the item.",
        request: { query: commentsQuery },
        responses: { 200: json(commentsSchema, "A page of comments") },
      }),
      async (c) => {
        const q = c.req.valid("query");
        return c.json(
          await listComments(contextOf(c), refOf(q.ref), { limit: q.limit, cursor: q.cursor }),
          200,
        );
      },
    )
    .openapi(
      route({
        method: "post",
        path: p("/comments"),
        tags,
        summary: "Add a comment or a reply",
        description:
          "You need the item's existing authority to comment. A comment on a file or an email is workspace discussion: it never edits the file and never sends email.",
        request: { body: body(commentInput) },
        responses: {
          201: json(z.object({ comment: commentSchema }), "The new comment"),
          ...INVALID,
        },
      }),
      async (c) => {
        const input = c.req.valid("json");
        return c.json(
          {
            comment: await addComment(contextOf(c), refOf(input.ref), {
              body: input.body,
              parentId: input.parentId,
            }),
          },
          201,
        );
      },
    )
    .openapi(
      route({
        method: "patch",
        path: p("/comments/{commentId}"),
        tags,
        summary: "Edit your comment",
        description: "Only the author. The comment then shows `editedAt`.",
        request: { params: commentParam, body: body(commentPatch) },
        responses: {
          200: json(z.object({ comment: commentSchema }), "The edited comment"),
          ...INVALID,
        },
      }),
      async (c) =>
        c.json(
          {
            comment: await updateComment(
              contextOf(c),
              c.req.valid("param").commentId,
              c.req.valid("json"),
            ),
          },
          200,
        ),
    )
    .openapi(
      route({
        method: "delete",
        path: p("/comments/{commentId}"),
        tags,
        summary: "Remove your comment",
        description: "Only the author. The text is deleted; replies stay in place.",
        request: { params: commentParam, query: removeQuery },
        responses: {
          200: json(
            z.object({ id: z.string(), removed: z.literal(true) }),
            "The comment is removed",
          ),
        },
      }),
      async (c) =>
        c.json(
          await deleteComment(
            contextOf(c),
            c.req.valid("param").commentId,
            c.req.valid("query").ref,
          ),
          200,
        ),
    );
}
