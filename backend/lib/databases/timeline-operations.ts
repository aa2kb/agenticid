import { z } from "@hono/zod-openapi";

import { body } from "../api/body";
import { json } from "../api/json";
import { INVALID, NOT_READY, TAGS } from "./operation";
import type { Operation } from "./operation";
import { commentParam, rowParam } from "./param-schemas";
import { commentInput, commentSchema, timelineQuery, timelineSchema } from "./timeline-schemas";

export const timelineOperation = {
  method: "get",
  path: "/{id}/tables/{table}/rows/{row}/timeline",
  tags: TAGS,
  summary: "A row's comments and activity",
  description:
    "`filter` is `all`, `comments` or `activity`; the counts cover all three. Activity is written by the service in the same transaction as the change and cannot be edited.",
  request: { params: rowParam, query: timelineQuery },
  responses: { 200: json(timelineSchema, "A page of entries, oldest first"), ...NOT_READY },
} satisfies Operation;

export const addCommentOperation = {
  method: "post",
  path: "/{id}/tables/{table}/rows/{row}/comments",
  tags: TAGS,
  summary: "Comment on a row (Commenter)",
  request: { params: rowParam, body: body(commentInput) },
  responses: {
    201: json(z.object({ comment: commentSchema }), "The comment"),
    ...INVALID,
    ...NOT_READY,
  },
} satisfies Operation;

export const getCommentOperation = {
  method: "get",
  path: "/{id}/comments/{commentId}",
  tags: TAGS,
  summary: "One comment",
  request: { params: commentParam },
  responses: { 200: json(z.object({ comment: commentSchema }), "The comment"), ...NOT_READY },
} satisfies Operation;

export const editCommentOperation = {
  method: "patch",
  path: "/{id}/comments/{commentId}",
  tags: TAGS,
  summary: "Edit your own comment",
  request: { params: commentParam, body: body(commentInput) },
  responses: {
    200: json(z.object({ comment: commentSchema }), "The comment"),
    ...INVALID,
    ...NOT_READY,
  },
} satisfies Operation;

export const removeCommentOperation = {
  method: "delete",
  path: "/{id}/comments/{commentId}",
  tags: TAGS,
  summary: "Remove a comment (its author, or an Owner)",
  description: "The text disappears; an activity entry records who removed it.",
  request: { params: commentParam },
  responses: {
    200: json(z.object({ id: z.string(), removed: z.literal(true) }), "Removed"),
    ...NOT_READY,
  },
} satisfies Operation;
