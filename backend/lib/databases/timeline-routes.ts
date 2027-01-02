import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../api/invalid";
import type { Mount } from "../api/mounted-route";
import type { ApiEnv } from "../api/route";
import { addComment } from "./add-comment";
import { editComment } from "./edit-comment";
import { getComment } from "./get-comment";
import { mountOperation } from "./mount-operation";
import { removeComment } from "./remove-comment";
import { timeline } from "./timeline";
import {
  addCommentOperation,
  editCommentOperation,
  getCommentOperation,
  removeCommentOperation,
  timelineOperation,
} from "./timeline-operations";
import { whoOf } from "./who-of";

/** The routes of the timeline and the comments of a row. */
export function timelineRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountOperation(mount, timelineOperation), async (c) => {
      const { id: databaseId, table, row } = c.req.valid("param");
      const target = { databaseId, table, row };
      return c.json(await timeline(whoOf(c.var.actor), target, c.req.valid("query")), 200);
    })
    .openapi(mountOperation(mount, addCommentOperation), async (c) => {
      const { id: databaseId, table, row } = c.req.valid("param");
      const target = { databaseId, table, row };
      const comment = await addComment(whoOf(c.var.actor), target, c.req.valid("json"));
      return c.json({ comment }, 201);
    })
    .openapi(mountOperation(mount, getCommentOperation), async (c) => {
      const { id, commentId } = c.req.valid("param");
      const comment = await getComment(whoOf(c.var.actor), id, commentId);
      return c.json({ comment }, 200);
    })
    .openapi(mountOperation(mount, editCommentOperation), async (c) => {
      const { id: databaseId, commentId } = c.req.valid("param");
      const target = { databaseId, commentId };
      const comment = await editComment(whoOf(c.var.actor), target, c.req.valid("json"));
      return c.json({ comment }, 200);
    })
    .openapi(mountOperation(mount, removeCommentOperation), async (c) => {
      const { id, commentId } = c.req.valid("param");
      return c.json(await removeComment(whoOf(c.var.actor), id, commentId), 200);
    });
}
