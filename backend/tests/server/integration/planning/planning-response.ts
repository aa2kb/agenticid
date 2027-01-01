import { z } from "zod";

import { deadlineSchema } from "@/server/planning/api/deadline-schemas";
import { eventSchema } from "@/server/planning/api/event-schemas";
import { listSchema } from "@/server/planning/api/list-schemas";
import { taskSchema } from "@/server/planning/api/task-schemas";

/** Validate the payloads we inspect without modifying the complete responses used in parity traces. */
export const response = {
  event: z.object({ event: eventSchema }),
  events: z.object({ events: z.array(eventSchema) }),
  list: z.object({ list: listSchema }),
  lists: z.object({ lists: z.array(listSchema) }),
  task: z.object({ task: taskSchema }),
  tasks: z.object({ tasks: z.array(taskSchema) }),
  deadlines: z.object({ deadlines: z.array(deadlineSchema) }),
  team: z.object({ team: z.object({ id: z.string() }) }),
  next: z.object({ next: z.string() }),
  error: z.object({ error: z.object({ code: z.string(), message: z.string() }) }),
  counts: z.object({ counts: z.object({ calendar: z.number(), tasks: z.number() }) }),
  activity: z.object({ events: z.array(z.object({ title: z.string() })) }),
} as const;
