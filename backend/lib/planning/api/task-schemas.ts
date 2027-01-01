import { z } from "@hono/zod-openapi";

import { linkFields } from "../../items/link-schema";
import { PRIORITIES, STATUSES } from "../tasks/rules";
import { recordParam } from "./record-param";
import { agentParam, agentRef } from "./subject-schemas";
import { day } from "./time-schemas";

export const taskParam = recordParam("task", "tk");

export const status = z.enum(STATUSES).openapi({ description: "To do, In progress or Done" });
export const priority = z.enum(PRIORITIES);

export const taskSchema = z
  .object({
    id: z.string(),
    list: z.object({
      id: z.string(),
      name: z.string(),
      access: z.enum(["personal", "shared"]),
      team: z.object({ id: z.string(), name: z.string() }).nullable(),
    }),
    title: z.string(),
    notes: z.string(),
    assignee: agentRef.nullable().openapi({ description: "null is Unassigned" }),
    dueDate: z.string().nullable(),
    status,
    priority,
    done: z.boolean(),
    createdBy: agentRef.nullable(),
    createdAt: z.string(),
    updatedAt: z.string(),
    completedAt: z.string().nullable(),
    ...linkFields,
  })
  .openapi("Task");

export const tasksQuery = z.object({
  agent: agentParam,
  list: z.string().max(100).optional().openapi({ description: "Only this list (tl_…)" }),
  state: z
    .enum(["open", "done", "all"])
    .optional()
    .openapi({ description: "open = To do and In progress; done; all. Default all" }),
  status: status.optional(),
  q: z
    .string()
    .max(200)
    .optional()
    .openapi({ description: "Keeps tasks whose title or notes contain this text" }),
  assignee: z
    .string()
    .max(100)
    .optional()
    .openapi({ description: "An agent id or slug, or none for Unassigned" }),
  priority: priority.optional(),
  dueFrom: day.optional(),
  dueTo: day.optional(),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});
