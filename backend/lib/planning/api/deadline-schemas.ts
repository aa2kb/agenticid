import { z } from "@hono/zod-openapi";

import { PRIORITIES, STATUSES } from "../tasks/rules";
import { agentParam, agentRef } from "./subject-schemas";
import { day } from "./time-schemas";

export const deadlinesQuery = z.object({
  agent: agentParam,
  from: day.optional().openapi({ description: "First day (YYYY-MM-DD)" }),
  to: day.optional().openapi({ description: "Last day (YYYY-MM-DD)" }),
});
export const deadlineSchema = z
  .object({
    taskId: z.string(),
    title: z.string(),
    date: z.string(),
    status: z.enum(STATUSES),
    priority: z.enum(PRIORITIES),
    list: z.object({ id: z.string(), name: z.string() }),
  })
  .openapi("TaskDeadline");

export const deadlinesAnswer = z.object({ agent: agentRef, deadlines: z.array(deadlineSchema) });
