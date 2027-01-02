/** The item links and comments API's shapes, declared once: validation and the OpenAPI description come from these. */
import { z } from "@hono/zod-openapi";

import { COMMENT_MAX } from "@/lib/items/comment-limit";
import { ITEM_KIND_LIST } from "@/lib/items/item-kinds";

/** Longer than any ref or permanent link. */
const REF_MAX = 600;
const REF_HELP =
  "An item reference such as `row/<database id>/<table key>/<row id>`, or its permanent link (`https://app.agenticid.cloud/items/…`). Kinds: agent, team, database, table, row, drive, folder, file, list, task, calendar, event, inbox, thread, message";

export const refQuery = z.object({
  ref: z
    .string()
    .min(1)
    .max(REF_MAX)
    .openapi({ description: REF_HELP, example: "task/tk_0123456789abcdef" }),
});

export const commentsQuery = refQuery.extend({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(100)
    .optional()
    .openapi({ description: "At most 100; default 50" }),
  cursor: z.string().optional().openapi({ description: "`next` from the previous page" }),
});

export const commentParam = z.object({
  commentId: z.string().openapi({
    param: { name: "commentId", in: "path" },
    description:
      "The comment id (ic_…, or cm_… for a row comment kept in the database's own timeline)",
  }),
});
export const removeQuery = z.object({
  ref: z.string().min(1).max(REF_MAX).optional().openapi({
    description:
      "Needed only for a row comment of the database's own timeline (cm_…): the row it belongs to",
  }),
});

export const commentInput = z
  .strictObject({
    ref: z.string().min(1).max(REF_MAX).openapi({ description: REF_HELP }),
    body: z
      .string()
      .min(1)
      .max(COMMENT_MAX)
      .openapi({ description: `The comment, 1 to ${COMMENT_MAX} characters` }),
    parentId: z.string().nullable().optional().openapi({
      description:
        "Reply to this comment of the same item. A reply to a reply joins the same thread",
    }),
  })
  .openapi("ItemCommentInput");

export const commentPatch = z
  .strictObject({
    body: z.string().min(1).max(COMMENT_MAX),
    ref: z.string().min(1).max(REF_MAX).optional().openapi({
      description: "Needed only for a row comment of the database's own timeline (cm_…)",
    }),
  })
  .openapi("ItemCommentPatch");

const crumb = z.object({
  label: z.string(),
  path: z.string().openapi({ description: "The console path" }),
  ref: z.string().nullable(),
});
const detail = z.object({ label: z.string(), value: z.string() });

export const itemSchema = z
  .object({
    ref: z.string().openapi({
      description: "The canonical reference (ids only, so it survives renames and moves)",
    }),
    kind: z.enum(ITEM_KIND_LIST),
    id: z.string().openapi({ description: "The last id of the reference" }),
    title: z.string(),
    subtitle: z.string(),
    typeLabel: z.string(),
    url: z
      .string()
      .openapi({ description: "The permanent link: opens the item's full page in the console" }),
    path: z.string(),
    area: z.enum(["agents", "org-chart", "databases", "drive", "tasks", "calendar", "inbox"]),
    nativePath: z
      .string()
      .nullable()
      .openapi({ description: "The same record in its own console screen" }),
    parent: crumb.openapi({ description: "The item's parent as it is now (Back to …)" }),
    breadcrumbs: z.array(crumb),
    details: z.array(detail),
    chips: z.array(detail),
    access: z.object({ read: z.literal(true), comment: z.boolean() }),
  })
  .openapi("Item");

export const commentSchema = z
  .object({
    id: z.string(),
    ref: z.string(),
    parentId: z.string().nullable(),
    author: z.object({ type: z.enum(["agent", "member"]), id: z.string(), name: z.string() }),
    body: z.string().openapi({ description: "Empty once removed" }),
    createdAt: z.string(),
    editedAt: z.string().nullable(),
    removed: z.boolean(),
    can: z
      .object({ edit: z.boolean(), remove: z.boolean() })
      .openapi({ description: "What you may do with this comment" }),
  })
  .openapi("ItemComment");

export const commentsSchema = z
  .object({
    item: z.object({ ref: z.string(), title: z.string(), url: z.string() }),
    comments: z.array(commentSchema),
    next: z.string().nullable(),
    total: z.number().openapi({ description: "Comments and replies that are not removed" }),
    access: z.object({ read: z.literal(true), comment: z.boolean() }),
  })
  .openapi("ItemComments");
