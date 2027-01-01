import { z } from "@hono/zod-openapi";

import { linkFields } from "../items/link-schema";
import { displaySchema } from "../workspace/routes";
/** The shapes of the Calendar and Tasks API, declared once: validation and the OpenAPI description come from these. */
import { principal } from "../workspace/sharing";
import { LOCATION_MAX, NOTES_MAX, TITLE_MAX, GUESTS_MAX } from "./calendar";
import { LIST_NAME_MAX, TASK_NOTES_MAX, TASK_TITLE_MAX } from "./tasks";

const agentRef = z.object({ id: z.string(), slug: z.string(), name: z.string() });
const agentParam = z.string().max(100).optional().openapi({
  description:
    "Whose calendar or tasks: an agent id (ag_…) or slug. Default: the calling agent. Only that agent and workspace admins may change it; console read-only members may read.",
});

export const idParam = (name: string, prefix: string) =>
  z.object({
    id: z.string().openapi({
      param: { name: "id", in: "path" },
      description: `The ${name}'s id (${prefix}_…)`,
    }),
  });
export const eventParam = idParam("event", "ce");
export const listParam = idParam("task list", "tl");
export const taskParam = idParam("task", "tk");

export const subjectQuery = z.object({ agent: agentParam });

const day = z.string().openapi({ example: "2026-12-14" });
const when = z.string().openapi({
  description:
    "A day (2026-12-14) or an instant with an offset (2026-12-14T09:00:00+04:00); a time without an offset is read in Dubai time (UTC+4)",
});

// --- calendar ---

/** The guest's private answer link (a guest outside the workspace): the one-event view the link opens. */
export const rsvpParam = z.object({
  token: z.string().openapi({
    param: { name: "token", in: "path" },
    description:
      "The guest's private token: the last part of the answer link in the invitation email (https://app.agenticid.cloud/rsvp/<token>)",
  }),
});
export const rsvpSchema = z
  .object({
    title: z.string(),
    branding: displaySchema,
    organizer: z.string().openapi({ description: "The organizer's name" }),
    when: z.string().openapi({ description: "The time in words, in Dubai time" }),
    allDay: z.boolean(),
    start: z.string(),
    end: z.string(),
    repeat: z.enum(["none", "daily", "weekly", "monthly"]),
    location: z.string(),
    notes: z.string(),
    guest: z.string().openapi({ description: "The address the invitation was sent to" }),
    response: z.enum(["needs_response", "accepted", "tentative", "declined"]),
  })
  .openapi("GuestInvitation");
export const rsvpInput = z
  .object({ response: z.enum(["accepted", "tentative", "declined"]) })
  .openapi("GuestAnswer");

export const eventSchema = z
  .object({
    id: z.string(),
    title: z.string(),
    notes: z.string(),
    location: z.string().openapi({ description: "A place or a meeting link" }),
    allDay: z.boolean(),
    start: z
      .string()
      .openapi({ description: "Timed: ISO 8601 with +04:00. All-day: the first day (YYYY-MM-DD)" }),
    end: z.string().openapi({
      description:
        "Timed: the instant it ends (exclusive). All-day: the last day it covers (inclusive)",
    }),
    repeat: z.enum(["none", "daily", "weekly", "monthly"]),
    organizer: agentRef.nullable(),
    role: z.enum(["organizer", "guest"]).openapi({ description: "Your part in the event" }),
    response: z
      .enum(["needs_response", "accepted", "tentative", "declined"])
      .nullable()
      .openapi({ description: "Your answer when you are a guest; null for the organizer" }),
    guests: z.array(
      z.object({
        email: z.string(),
        agent: agentRef.nullable(),
        response: z.enum(["needs_response", "accepted", "tentative", "declined"]),
        delivery: z.enum(["agent", "emailed", "not_sent", "failed"]).openapi({
          description:
            "agent: an agent of the workspace, who has the event in its calendar. emailed: an outside address that was sent the invitation (it answers on its own link). failed: the invitation could not be sent; saving the event again tries again. not_sent: not mailed yet",
        }),
      }),
    ),
    can: z.object({ edit: z.boolean(), delete: z.boolean(), respond: z.boolean() }),
    createdAt: z.string(),
    updatedAt: z.string(),
    ...linkFields,
  })
  .openapi("CalendarEvent");

export const eventsQuery = z.object({
  agent: agentParam,
  from: when.optional().openapi({ description: "Start of the range. Default: today (Dubai)" }),
  to: when.optional().openapi({
    description: "End of the range (exclusive). Default: 62 days after from; at most 400 days",
  }),
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(500).optional(),
});

export const invitationsQuery = eventsQuery.extend({
  response: z
    .enum(["needs_response", "accepted", "tentative", "declined"])
    .optional()
    .openapi({ description: "Only invitations with this answer" }),
});

const eventFields = {
  title: z.string().max(TITLE_MAX + 100),
  notes: z
    .string()
    .max(NOTES_MAX + 100)
    .optional(),
  location: z
    .string()
    .max(LOCATION_MAX + 100)
    .optional(),
  allDay: z
    .boolean()
    .optional()
    .openapi({ description: "An all-day event covers whole days; send start and end as days" }),
  start: when,
  end: when.optional().openapi({
    description:
      "Default: one hour after start (timed) or the start day (all-day). Timed: must be after start. All-day: the last day, on or after start",
  }),
  repeat: z.enum(["none", "daily", "weekly", "monthly"]).optional().openapi({
    description: "Default none. A repeating event is one record that repeats from its start",
  }),
  guests: z
    .array(z.string().max(254))
    .max(GUESTS_MAX)
    .optional()
    .openapi({
      description: `Up to ${GUESTS_MAX} email addresses. A guest that is an agent of the workspace receives the invitation in its calendar; other addresses are recorded and not emailed`,
    }),
};

export const eventInput = z.strictObject(eventFields).openapi("CalendarEventInput");
export const eventPatch = z
  .strictObject({ ...eventFields, title: eventFields.title.optional(), start: when.optional() })
  .refine((v) => Object.keys(v).length > 0, { message: "Send at least one field to change" })
  .openapi("CalendarEventChange", {
    description:
      "Only the organizer changes an event. Leave out what stays. Changing the start, end, all-day or repeat asks every guest to answer again. Changing only start keeps the duration; switching all-day needs start and end",
  });

export const respondInput = z
  .strictObject({ response: z.enum(["accepted", "tentative", "declined"]) })
  .openapi("CalendarResponse");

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
    status: z.enum(["todo", "in_progress", "done"]),
    priority: z.enum(["low", "normal", "high", "urgent"]),
    list: z.object({ id: z.string(), name: z.string() }),
  })
  .openapi("TaskDeadline");

// --- tasks ---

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

const status = z
  .enum(["todo", "in_progress", "done"])
  .openapi({ description: "To do, In progress or Done" });
const priority = z.enum(["low", "normal", "high", "urgent"]);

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

const taskFields = {
  title: z.string().max(TASK_TITLE_MAX + 100),
  notes: z
    .string()
    .max(TASK_NOTES_MAX + 100)
    .optional(),
  assignee: z.string().max(100).nullable().optional().openapi({
    description:
      "An agent id or slug; null or leave out for Unassigned. A shared list: an active member of its team. A personal list: its owner",
  }),
  dueDate: day.nullable().optional().openapi({ description: "YYYY-MM-DD, or null for none" }),
  status: status.optional(),
  priority: priority.optional(),
};
export const taskInput = z
  .strictObject({
    list: z.string().max(100).openapi({ description: "The list (tl_…) to add the task to" }),
    ...taskFields,
  })
  .openapi("TaskInput");
export const taskPatch = z
  .strictObject({ ...taskFields, title: taskFields.title.optional() })
  .refine((v) => Object.keys(v).length > 0, { message: "Send at least one field to change" })
  .openapi("TaskChange", {
    description: "Set status to done to complete a task, or back to todo to reopen it",
  });
