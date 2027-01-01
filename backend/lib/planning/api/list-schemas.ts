import { z } from "@hono/zod-openapi";

import { linkFields } from "../../items/link-schema";
import { principal } from "../../workspace/sharing";
import { LIST_NAME_MAX } from "../tasks/rules";
import { recordParam } from "./record-param";

export const listParam = recordParam("task list", "tl");

export const listSchema = z
  .object({
    id: z.string(),
    name: z.string(),
    owner: principal,
    access: z.enum(["personal", "shared"]),
    team: z.object({ id: z.string(), name: z.string(), default: z.boolean() }).nullable(),
    openCount: z.number(),
    taskCount: z.number(),
    can: z.object({ addTasks: z.boolean(), rename: z.boolean(), delete: z.boolean() }),
    createdAt: z.string(),
    updatedAt: z.string(),
    ...linkFields,
  })
  .openapi("TaskList");

export const listInput = z
  .strictObject({
    name: z.string().max(LIST_NAME_MAX + 50),
    team: z.string().max(100).nullable().optional().openapi({
      description:
        "A team id (tm_…) to share the list with that team; leave out for a personal list",
    }),
  })
  .openapi("TaskListInput");
export const listPatch = z
  .strictObject({ name: z.string().max(LIST_NAME_MAX + 50) })
  .openapi("TaskListChange");
