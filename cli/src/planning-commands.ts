import { bool, enc, list, need, num, query, show, str, YES, confirmed } from "./helpers";
import type { Json } from "./helpers";
/**
 * The commands for the calendar and for tasks. Each one is one API call and takes every option of it
 * . `--agent` says whose calendar or tasks (default: yours); only that agent
 * and workspace admins may change them.
 */
import { clip, table, when } from "./render";
import { CliError, EXIT } from "./types";
import type { Command, Context, Flag } from "./types";

const AGENT: Flag = {
  name: "agent",
  type: "string",
  description:
    "Whose calendar or tasks: agent id or slug (default: you). Changing someone else's needs a manager key",
};
const PAGE: Flag[] = [
  { name: "limit", type: "number", description: "How many (default 100)" },
  { name: "cursor", type: "string", description: "The `next` value of the previous page" },
];
const more = (answer: Json) => (answer.next ? `More: --cursor ${answer.next}\n` : "");
const lines = (rows: string[][], head: string[], empty: string) =>
  rows.length > 0 ? table(rows, head) : `${empty}\n`;
const agent = (c: Context) => str(c, "agent");

/** A flag that may be given, given as --no-x, or left out. */
const maybe = (c: Context, name: string): boolean | undefined => {
  const v = c.parsed.flags[name];
  return typeof v === "boolean" ? v : undefined;
};

const clean = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const GUEST_LINK = {
  name: "link",
  description:
    "The answer link from the invitation email (https://app.agenticid.cloud/rsvp/<token>), or just its token",
  required: true,
};
/** The token of the guest's link, whether the whole link or the token alone was given. */
const guestToken = (c: Context) => {
  const given = c.parsed.positionals[0] ?? "";
  const token =
    /\/rsvp\/([A-Za-z0-9_-]+)\/?(?:[?#].*)?$/.exec(given)?.[1] ??
    (/^[A-Za-z0-9_-]+$/.test(given) ? given : "");
  if (!token) {
    throw new CliError(
      "usage",
      "Give the answer link from the invitation email, or its token",
      EXIT.usage,
    );
  }
  return token;
};
const guestLines = (e: Json) =>
  `${e.title}\nOrganizer ${e.organizer}\nWhen      ${e.when}\n${e.location ? `Where     ${e.location}\n` : ""}You       ${e.guest} (${e.response})\n${e.notes ? `\n${e.notes}\n` : ""}`;

const EVENT_ARG = { name: "event", description: "Event id (ce_…)", required: true };
const TASK_ARG = { name: "task", description: "Task id (tk_…)", required: true };
const LIST_ARG = { name: "list", description: "List id (tl_…)", required: true };

const EVENT_FLAGS: Flag[] = [
  { name: "title", type: "string", description: "Event title" },
  {
    name: "start",
    type: "string",
    description:
      "Start: 2026-12-14T09:00:00+04:00 (a time without an offset is Dubai time), or a day for an all-day event",
  },
  {
    name: "end",
    type: "string",
    description:
      "End: after the start (timed), or the last day (all-day). Default: one hour after start / the start day",
  },
  {
    name: "all-day",
    type: "boolean",
    description: "A whole-day event (--no-all-day for a timed one)",
  },
  { name: "repeat", type: "string", description: "none, daily, weekly or monthly" },
  {
    name: "guest",
    type: "list",
    description:
      "Guest email address (repeat the flag or comma-separate). Agents of the workspace get an invitation",
  },
  { name: "location", type: "string", description: "A place or a meeting link" },
  { name: "notes", type: "string", description: "Notes" },
];

const eventRow = (e: Json) => [
  e.id,
  e.allDay ? `${e.start} (all day)` : when(e.start),
  e.title,
  e.repeat === "none" ? "" : e.repeat,
  e.role === "guest" ? `guest: ${e.response}` : "organizer",
];
const eventLines = (e: Json) =>
  `${e.title}\nId        ${e.id}\nStart     ${e.start}\nEnd       ${e.end}${e.allDay ? " (all day, last day)" : ""}\nRepeat    ${e.repeat}\nOrganizer ${e.organizer ? `${e.organizer.name} (${e.organizer.slug})` : "?"}\nYou are   ${e.role}${e.response ? ` (${e.response})` : ""}\n${e.location ? `Where     ${e.location}\n` : ""}${e.guests.length > 0 ? `Guests    ${e.guests.map((g: Json) => `${g.email} [${g.response}]`).join(", ")}\n` : ""}${e.notes ? `\n${e.notes}\n` : ""}`;

const eventPage = (answer: Json) =>
  lines(answer.events.map(eventRow), ["ID", "WHEN", "TITLE", "REPEAT", "YOU"], "No events") +
  more(answer);

const taskRow = (t: Json) => [
  t.id,
  t.done ? "[x]" : "[ ]",
  clip(t.title, 50),
  t.dueDate ?? "",
  t.priority,
  t.status,
  t.assignee?.slug ?? "unassigned",
  t.list.name,
];
const TASK_HEAD = ["ID", "", "TASK", "DUE", "PRIORITY", "STATUS", "ASSIGNEE", "LIST"];

/** Words for "no one" and "no date" so a flag can clear a value. */
const nothing = (value: string | undefined) =>
  value === undefined ? undefined : /^(none|unassigned|)$/i.test(value) ? null : value;

const TASK_FLAGS: Flag[] = [
  { name: "title", type: "string", description: "Task title" },
  { name: "notes", type: "string", description: "Notes" },
  {
    name: "assignee",
    type: "string",
    description:
      "Agent id or slug; `none` for Unassigned. Shared list: an active member of its team. Personal list: its owner",
  },
  { name: "due", type: "string", description: "Due day, YYYY-MM-DD; `none` to clear" },
  { name: "status", type: "string", description: "todo, in_progress or done" },
  { name: "priority", type: "string", description: "low, normal, high or urgent" },
];

const taskBody = (c: Context) =>
  clean({
    title: str(c, "title"),
    notes: str(c, "notes"),
    assignee: nothing(str(c, "assignee")),
    dueDate: nothing(str(c, "due")),
    status: str(c, "status"),
    priority: str(c, "priority"),
  });

const listRow = (l: Json) => [
  l.id,
  l.name,
  l.access === "shared" ? `shared: ${l.team?.name ?? ""}` : "personal",
  String(l.openCount),
  String(l.taskCount),
];

export const planningCommands: Command[] = [
  // ---- calendar ----
  {
    path: ["calendar", "events", "list"],
    summary: "List events on a calendar in a range (organized and invited to)",
    example: "agenticid calendar events list --from 2026-12-01 --to 2027-01-01",
    positionals: [],
    flags: [
      AGENT,
      {
        name: "from",
        type: "string",
        description: "Start of the range: a day or a time with an offset (default: today)",
      },
      {
        name: "to",
        type: "string",
        description:
          "End of the range, exclusive (default: 62 days after --from; at most 400 days)",
      },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/calendar/events${query({ agent: agent(c), from: str(c, "from"), to: str(c, "to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(c, answer, () => eventPage(answer));
    },
  },
  {
    path: ["calendar", "events", "get"],
    summary: "Show one event you organize or were invited to",
    example: "agenticid calendar events get ce_abc123",
    positionals: [EVENT_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`,
      )) as Json;
      show(c, answer, () => eventLines(answer.event));
    },
  },
  {
    path: ["calendar", "events", "create"],
    summary: "Create an event; you become the organizer",
    example:
      'agenticid calendar events create --title "Standup" --start 2026-12-14T09:00:00+04:00 --end 2026-12-14T09:30:00+04:00 --repeat weekly --guest ada@your-workspace.agenticid.cloud',
    positionals: [],
    flags: [AGENT, ...EVENT_FLAGS],
    auth: true,
    run: async (c) => {
      const body = clean({
        title: need(c, "title"),
        start: need(c, "start"),
        end: str(c, "end"),
        allDay: maybe(c, "all-day"),
        repeat: str(c, "repeat"),
        guests: c.parsed.flags.guest === undefined ? undefined : list(c, "guest"),
        location: str(c, "location"),
        notes: str(c, "notes"),
      });
      const answer = (await c.call(
        "POST",
        `/v1/calendar/events${query({ agent: agent(c) })}`,
        body,
      )) as Json;
      show(c, answer, () => `Created ${answer.event.title} (${answer.event.id})\n`);
    },
  },
  {
    path: ["calendar", "events", "update"],
    summary: "Change an event (organizer only); moving it asks every guest to answer again",
    example: "agenticid calendar events update ce_abc123 --start 2026-12-15T10:00:00+04:00",
    positionals: [EVENT_ARG],
    flags: [
      AGENT,
      ...EVENT_FLAGS,
      { name: "clear-guests", type: "boolean", description: "Remove every guest" },
    ],
    auth: true,
    run: async (c) => {
      const guests = bool(c, "clear-guests")
        ? []
        : c.parsed.flags.guest === undefined
          ? undefined
          : list(c, "guest");
      const body = clean({
        title: str(c, "title"),
        start: str(c, "start"),
        end: str(c, "end"),
        allDay: maybe(c, "all-day"),
        repeat: str(c, "repeat"),
        guests,
        location: str(c, "location"),
        notes: str(c, "notes"),
      });
      if (Object.keys(body).length === 0) {
        throw new CliError(
          "usage",
          "Give at least one thing to change, such as --title or --start",
          EXIT.usage,
        );
      }
      const answer = (await c.call(
        "PATCH",
        `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`,
        body,
      )) as Json;
      show(c, answer, () => `Updated ${answer.event.title} (${answer.event.id})\n`);
    },
  },
  {
    path: ["calendar", "events", "delete"],
    summary: "Delete an event (organizer only); a repeating event loses every occurrence",
    example: "agenticid calendar events delete ce_abc123",
    positionals: [EVENT_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "DELETE",
        `/v1/calendar/events/${enc(c, 0)}${query({ agent: agent(c) })}`,
      )) as Json;
      show(c, answer, () =>
        answer.occurrencesRemoved ? "Deleted the event and all its occurrences\n" : "Deleted\n",
      );
    },
  },
  {
    path: ["calendar", "events", "respond"],
    summary: "Answer an invitation: accepted, tentative or declined",
    example: "agenticid calendar events respond ce_abc123 --response tentative",
    positionals: [EVENT_ARG],
    flags: [
      AGENT,
      { name: "response", type: "string", description: "accepted, tentative or declined" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "POST",
        `/v1/calendar/events/${enc(c, 0)}/respond${query({ agent: agent(c) })}`,
        { response: need(c, "response") },
      )) as Json;
      show(c, answer, () => `You answered ${answer.event.response} to ${answer.event.title}\n`);
    },
  },
  {
    path: ["calendar", "rsvp", "view"],
    summary:
      "Guest outside the workspace: read the invitation behind your private link (no sign-in, no key)",
    example: "agenticid calendar rsvp view https://app.agenticid.cloud/rsvp/<token>",
    positionals: [GUEST_LINK],
    flags: [],
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/calendar/rsvp/${guestToken(c)}`,
        undefined,
        undefined,
        false,
        { anonymous: true },
      )) as Json;
      show(c, answer, () => guestLines(answer));
    },
  },
  {
    path: ["calendar", "rsvp", "answer"],
    summary:
      "Guest outside the workspace: answer accepted, tentative or declined on your private link (no sign-in, no key)",
    example:
      "agenticid calendar rsvp answer https://app.agenticid.cloud/rsvp/<token> --response accepted",
    positionals: [GUEST_LINK],
    flags: [{ name: "response", type: "string", description: "accepted, tentative or declined" }],
    run: async (c) => {
      const answer = (await c.call(
        "POST",
        `/v1/calendar/rsvp/${guestToken(c)}`,
        { response: need(c, "response") },
        undefined,
        false,
        { anonymous: true },
      )) as Json;
      show(c, answer, () => `You answered ${answer.response} to ${answer.title}\n`);
    },
  },
  {
    path: ["calendar", "invitations"],
    summary: "List the events you were invited to (not the ones you organize)",
    example: "agenticid calendar invitations --response needs_response",
    positionals: [],
    flags: [
      AGENT,
      {
        name: "response",
        type: "string",
        description: "needs_response, accepted, tentative or declined",
      },
      { name: "from", type: "string", description: "Start of the range (default: today)" },
      { name: "to", type: "string", description: "End of the range, exclusive" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/calendar/invitations${query({ agent: agent(c), response: str(c, "response"), from: str(c, "from"), to: str(c, "to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(c, answer, () => eventPage(answer));
    },
  },
  {
    path: ["calendar", "deadlines"],
    summary:
      "List open tasks assigned to the agent with a due date (the calendar's task-deadline overlay)",
    example: "agenticid calendar deadlines --from 2026-12-01 --to 2026-12-31",
    positionals: [],
    flags: [
      AGENT,
      { name: "from", type: "string", description: "First day, YYYY-MM-DD" },
      { name: "to", type: "string", description: "Last day, YYYY-MM-DD" },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/calendar/task-deadlines${query({ agent: agent(c), from: str(c, "from"), to: str(c, "to") })}`,
      )) as Json;
      show(c, answer, () =>
        lines(
          answer.deadlines.map((d: Json) => [
            d.date,
            d.taskId,
            clip(d.title, 50),
            d.priority,
            d.list.name,
          ]),
          ["DUE", "TASK ID", "TITLE", "PRIORITY", "LIST"],
          "No task deadlines",
        ),
      );
    },
  },

  // ---- task lists ----
  {
    path: ["tasks", "lists", "list"],
    summary: "List the task lists you may open, with open counts",
    example: "agenticid tasks lists list",
    positionals: [],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/tasks/lists${query({ agent: agent(c) })}`)) as Json;
      show(c, answer, () =>
        lines(answer.lists.map(listRow), ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], "No lists"),
      );
    },
  },
  {
    path: ["tasks", "lists", "get"],
    summary: "Show one list you may open",
    example: "agenticid tasks lists get tl_abc123",
    positionals: [LIST_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`,
      )) as Json;
      show(c, answer, () =>
        lines([listRow(answer.list)], ["ID", "NAME", "ACCESS", "OPEN", "TASKS"], "No lists"),
      );
    },
  },
  {
    path: ["tasks", "lists", "create"],
    summary: "Create a list: personal, or shared with a team you belong to",
    example: 'agenticid tasks lists create --name "Launch" --team tm_abc123',
    positionals: [],
    flags: [
      AGENT,
      {
        name: "name",
        type: "string",
        description: "List name (unique among your personal lists, or in the team)",
      },
      {
        name: "team",
        type: "string",
        description: "Team id (tm_…) to share the list with; leave out for a personal list",
      },
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "POST",
        `/v1/tasks/lists${query({ agent: agent(c) })}`,
        clean({ name: need(c, "name"), team: str(c, "team") }),
      )) as Json;
      show(c, answer, () => `Created ${answer.list.name} (${answer.list.id})\n`);
    },
  },
  {
    path: ["tasks", "lists", "update"],
    summary: "Rename a list (its owner; a shared list: its creator, the team's owner or managers)",
    example: 'agenticid tasks lists update tl_abc123 --name "Launch plan"',
    positionals: [LIST_ARG],
    flags: [AGENT, { name: "name", type: "string", description: "New name" }],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "PATCH",
        `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`,
        { name: need(c, "name") },
      )) as Json;
      show(c, answer, () => `Renamed to ${answer.list.name}\n`);
    },
  },
  {
    path: ["tasks", "lists", "delete"],
    summary: "Delete a list and every task in it",
    example: "agenticid tasks lists delete tl_abc123 --yes",
    positionals: [LIST_ARG],
    flags: [AGENT, YES],
    auth: true,
    run: async (c) => {
      confirmed(c, "Deleting a list and its tasks");
      const answer = (await c.call(
        "DELETE",
        `/v1/tasks/lists/${enc(c, 0)}${query({ agent: agent(c) })}`,
      )) as Json;
      show(
        c,
        answer,
        () =>
          `Deleted the list and ${answer.tasksRemoved} task${answer.tasksRemoved === 1 ? "" : "s"}\n`,
      );
    },
  },
  {
    path: ["tasks", "teams"],
    summary: "List the teams you may share a new list with",
    example: "agenticid tasks teams",
    positionals: [],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("GET", `/v1/tasks/teams${query({ agent: agent(c) })}`)) as Json;
      show(c, answer, () =>
        lines(
          answer.teams.map((t: Json) => [t.id, t.name, t.default ? "Default" : ""]),
          ["ID", "NAME", ""],
          "No teams",
        ),
      );
    },
  },

  // ---- tasks ----
  {
    path: ["tasks", "list"],
    summary: "List tasks of the lists you may open, with search and filters",
    example: "agenticid tasks list --list tl_abc123 --state open --q invoice --assignee none",
    positionals: [],
    flags: [
      AGENT,
      { name: "list", type: "string", description: "Only this list (tl_…)" },
      { name: "state", type: "string", description: "open, done or all (default all)" },
      { name: "status", type: "string", description: "todo, in_progress or done" },
      { name: "q", type: "string", description: "Title or notes contain this text" },
      {
        name: "assignee",
        type: "string",
        description: "Agent id or slug, or `none` for Unassigned",
      },
      { name: "priority", type: "string", description: "low, normal, high or urgent" },
      { name: "due-from", type: "string", description: "Due on or after this day (YYYY-MM-DD)" },
      { name: "due-to", type: "string", description: "Due on or before this day (YYYY-MM-DD)" },
      ...PAGE,
    ],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "GET",
        `/v1/tasks${query({ agent: agent(c), list: str(c, "list"), state: str(c, "state"), status: str(c, "status"), q: str(c, "q"), assignee: str(c, "assignee"), priority: str(c, "priority"), dueFrom: str(c, "due-from"), dueTo: str(c, "due-to"), limit: num(c, "limit"), cursor: str(c, "cursor") })}`,
      )) as Json;
      show(c, answer, () => lines(answer.tasks.map(taskRow), TASK_HEAD, "No tasks") + more(answer));
    },
  },
  {
    path: ["tasks", "get"],
    summary: "Show one task",
    example: "agenticid tasks get tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const { task: t } = (await c.call(
        "GET",
        `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`,
      )) as Json;
      show(
        c,
        { task: t },
        () =>
          `${t.title}\nId        ${t.id}\nList      ${t.list.name} (${t.list.access})\nStatus    ${t.status}\nPriority  ${t.priority}\nDue       ${t.dueDate ?? "none"}\nAssignee  ${t.assignee ? `${t.assignee.name} (${t.assignee.slug})` : "unassigned"}\n${t.notes ? `\n${t.notes}\n` : ""}`,
      );
    },
  },
  {
    path: ["tasks", "create"],
    summary: "Add a task to a list",
    example:
      'agenticid tasks create --list tl_abc123 --title "Send invoice" --assignee ada --due 2026-12-20 --priority high',
    positionals: [],
    flags: [AGENT, { name: "list", type: "string", description: "The list (tl_…)" }, ...TASK_FLAGS],
    auth: true,
    run: async (c) => {
      need(c, "title");
      const answer = (await c.call("POST", `/v1/tasks${query({ agent: agent(c) })}`, {
        list: need(c, "list"),
        ...taskBody(c),
      })) as Json;
      show(c, answer, () => `Created ${answer.task.title} (${answer.task.id})\n`);
    },
  },
  {
    path: ["tasks", "update"],
    summary: "Change a task (title, notes, assignee, due date, status, priority)",
    example: "agenticid tasks update tk_abc123 --status in_progress --due none",
    positionals: [TASK_ARG],
    flags: [AGENT, ...TASK_FLAGS],
    auth: true,
    run: async (c) => {
      const body = taskBody(c);
      if (Object.keys(body).length === 0) {
        throw new CliError(
          "usage",
          "Give at least one thing to change, such as --title or --status",
          EXIT.usage,
        );
      }
      const answer = (await c.call(
        "PATCH",
        `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`,
        body,
      )) as Json;
      show(c, answer, () => `Updated ${answer.task.title} (${answer.task.id})\n`);
    },
  },
  {
    path: ["tasks", "done"],
    summary: "Mark a task done (the same as `tasks update --status done`)",
    example: "agenticid tasks done tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, {
        status: "done",
      })) as Json;
      show(c, answer, () => `Done: ${answer.task.title}\n`);
    },
  },
  {
    path: ["tasks", "reopen"],
    summary: "Reopen a done task (the same as `tasks update --status todo`)",
    example: "agenticid tasks reopen tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call("PATCH", `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`, {
        status: "todo",
      })) as Json;
      show(c, answer, () => `Reopened: ${answer.task.title}\n`);
    },
  },
  {
    path: ["tasks", "delete"],
    summary: "Delete a task",
    example: "agenticid tasks delete tk_abc123",
    positionals: [TASK_ARG],
    flags: [AGENT],
    auth: true,
    run: async (c) => {
      const answer = (await c.call(
        "DELETE",
        `/v1/tasks/${enc(c, 0)}${query({ agent: agent(c) })}`,
      )) as Json;
      show(c, answer, () => "Deleted\n");
    },
  },
];
