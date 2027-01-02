/** What the item links and comments API offers, as its OpenAPI description reads it. The handlers are in `routes.ts`. */
import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import type { Operation } from "../api/mounted-route";
import { errorBody } from "../api/schemas";
import {
  commentInput,
  commentParam,
  commentPatch,
  commentSchema,
  commentsQuery,
  commentsSchema,
  itemSchema,
  refQuery,
  removeQuery,
} from "./schemas";

const tags = ["Item links and comments"];
const INVALID = {
  422: json(
    errorBody,
    "The comment is empty or too long, or replies to a comment of another item (`invalid_value`)",
  ),
};

export const OPEN_ITEM = {
  method: "get",
  path: "/items/resolve",
  tags,
  summary: "Open an item from its reference or permanent link",
  description:
    "Returns the item's title, details, permanent `url`, current `parent` and `breadcrumbs`, and whether you may comment. The parent is read from today's data, so a link keeps working after a rename or a move. An item that does not exist and one you may not open give the same 404.",
  request: { query: refQuery },
  responses: { 200: json(z.object({ item: itemSchema }), "The item") },
} satisfies Operation;

export const LIST_COMMENTS = {
  method: "get",
  path: "/items/comments",
  tags,
  summary: "Comments and replies on an item",
  description:
    "Oldest first, 50 at a time (`limit` up to 100). A reply has `parentId`. A removed comment with replies stays as a placeholder (`removed: true`, no text). You read the discussion only when you may open the item.",
  request: { query: commentsQuery },
  responses: { 200: json(commentsSchema, "A page of comments") },
} satisfies Operation;

export const ADD_COMMENT = {
  method: "post",
  path: "/items/comments",
  tags,
  summary: "Add a comment or a reply",
  description:
    "You need the item's existing authority to comment. A comment on a file or an email is workspace discussion: it never edits the file and never sends email.",
  request: { body: body(commentInput) },
  responses: {
    201: json(z.object({ comment: commentSchema }), "The new comment"),
    ...INVALID,
  },
} satisfies Operation;

export const EDIT_COMMENT = {
  method: "patch",
  path: "/items/comments/{commentId}",
  tags,
  summary: "Edit your comment",
  description: "Only the author. The comment then shows `editedAt`.",
  request: { params: commentParam, body: body(commentPatch) },
  responses: {
    200: json(z.object({ comment: commentSchema }), "The edited comment"),
    ...INVALID,
  },
} satisfies Operation;

export const REMOVE_COMMENT = {
  method: "delete",
  path: "/items/comments/{commentId}",
  tags,
  summary: "Remove your comment",
  description: "Only the author. The text is deleted; replies stay in place.",
  request: { params: commentParam, query: removeQuery },
  responses: {
    200: json(z.object({ id: z.string(), removed: z.literal(true) }), "The comment is removed"),
  },
} satisfies Operation;
