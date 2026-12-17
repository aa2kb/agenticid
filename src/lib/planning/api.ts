/** The browser's side of the Calendar and Tasks API: the console routes under /api/calendar and /api/tasks, for one agent (?agent=<slug>). */
import type {
  CalendarEventRecord,
  EventChange,
  EventInput,
  Response,
  ShareTarget,
  TaskChange,
  TaskDeadline,
  TaskInput,
  TaskListRecord,
  TaskRecord,
} from "./types";

export class PlanningError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const planningErrorText = (error: unknown): string =>
  error instanceof Error ? error.message : "Something went wrong.";

type Query = Record<string, string | number | null | undefined>;

function url(agent: string, path: string, query: Query = {}): string {
  const params = new URLSearchParams({ agent });
  for (const [key, value] of Object.entries(query))
    if (value !== null && value !== undefined && value !== "")
      params.set(key, String(value));
  return `${path}?${params}`;
}

async function send<T>(
  agent: string,
  path: string,
  init: {
    method?: string;
    body?: unknown;
    query?: Query;
    signal?: AbortSignal;
  } = {},
): Promise<T> {
  const response = await fetch(url(agent, path, init.query), {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers:
      init.body === undefined
        ? undefined
        : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!response.ok) {
    let code = "error";
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
    } catch {
      // Not JSON: keep the generic text.
    }
    throw new PlanningError(response.status, code, message);
  }
  return (await response.json()) as T;
}

const id = encodeURIComponent;

export const calendarApi = {
  /** Events (own and invited) that touch [from, to); both are instants or days. Reads every page of the range. */
  async events(
    agent: string,
    range: { from: string; to: string },
    signal?: AbortSignal,
  ): Promise<CalendarEventRecord[]> {
    const all: CalendarEventRecord[] = [];
    let cursor: string | null = null;
    do {
      const page: { events: CalendarEventRecord[]; next: string | null } =
        await send(agent, "/api/calendar/events", {
          query: { ...range, limit: 500, cursor },
          signal,
        });
      all.push(...page.events);
      cursor = page.next;
    } while (cursor && all.length < 5000);
    return all;
  },
  get: (agent: string, eventId: string, signal?: AbortSignal) =>
    send<{ event: CalendarEventRecord }>(
      agent,
      `/api/calendar/events/${id(eventId)}`,
      { signal },
    ).then((r) => r.event),
  create: (agent: string, body: EventInput) =>
    send<{ event: CalendarEventRecord }>(agent, "/api/calendar/events", {
      method: "POST",
      body,
    }).then((r) => r.event),
  update: (agent: string, eventId: string, body: EventChange) =>
    send<{ event: CalendarEventRecord }>(
      agent,
      `/api/calendar/events/${id(eventId)}`,
      { method: "PATCH", body },
    ).then((r) => r.event),
  remove: (agent: string, eventId: string) =>
    send<{ id: string; repeat: string; occurrencesRemoved: boolean }>(
      agent,
      `/api/calendar/events/${id(eventId)}`,
      { method: "DELETE" },
    ),
  respond: (
    agent: string,
    eventId: string,
    response: Exclude<Response, "needs_response">,
  ) =>
    send<{ event: CalendarEventRecord }>(
      agent,
      `/api/calendar/events/${id(eventId)}/respond`,
      { method: "POST", body: { response } },
    ).then((r) => r.event),
  deadlines: (
    agent: string,
    range: { from: string; to: string },
    signal?: AbortSignal,
  ) =>
    send<{ deadlines: TaskDeadline[] }>(agent, "/api/calendar/task-deadlines", {
      query: range,
      signal,
    }).then((r) => r.deadlines),
};

export const tasksApi = {
  lists: (agent: string, signal?: AbortSignal) =>
    send<{ lists: TaskListRecord[] }>(agent, "/api/tasks/lists", {
      signal,
    }).then((r) => r.lists),
  shareTargets: (agent: string, signal?: AbortSignal) =>
    send<{ teams: ShareTarget[] }>(agent, "/api/tasks/teams", { signal }).then(
      (r) => r.teams,
    ),
  createList: (agent: string, body: { name: string; team?: string | null }) =>
    send<{ list: TaskListRecord }>(agent, "/api/tasks/lists", {
      method: "POST",
      body,
    }).then((r) => r.list),
  renameList: (agent: string, listId: string, name: string) =>
    send<{ list: TaskListRecord }>(agent, `/api/tasks/lists/${id(listId)}`, {
      method: "PATCH",
      body: { name },
    }).then((r) => r.list),
  removeList: (agent: string, listId: string) =>
    send<{ id: string; tasksRemoved: number }>(
      agent,
      `/api/tasks/lists/${id(listId)}`,
      { method: "DELETE" },
    ),
  /** Every task of a list (the screen filters and searches them itself, so counts and filters agree). */
  async tasks(
    agent: string,
    listId: string,
    signal?: AbortSignal,
  ): Promise<TaskRecord[]> {
    const all: TaskRecord[] = [];
    let cursor: string | null = null;
    do {
      const page: { tasks: TaskRecord[]; next: string | null } = await send(
        agent,
        "/api/tasks",
        { query: { list: listId, state: "all", limit: 500, cursor }, signal },
      );
      all.push(...page.tasks);
      cursor = page.next;
    } while (cursor && all.length < 5000);
    return all;
  },
  get: (agent: string, taskId: string, signal?: AbortSignal) =>
    send<{ task: TaskRecord }>(agent, `/api/tasks/${id(taskId)}`, {
      signal,
    }).then((r) => r.task),
  create: (agent: string, body: TaskInput) =>
    send<{ task: TaskRecord }>(agent, "/api/tasks", {
      method: "POST",
      body,
    }).then((r) => r.task),
  update: (agent: string, taskId: string, body: TaskChange) =>
    send<{ task: TaskRecord }>(agent, `/api/tasks/${id(taskId)}`, {
      method: "PATCH",
      body,
    }).then((r) => r.task),
  remove: (agent: string, taskId: string) =>
    send<{ id: string }>(agent, `/api/tasks/${id(taskId)}`, {
      method: "DELETE",
    }),
};
