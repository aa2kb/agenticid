/** Every Calendar and Tasks operation once per interface (HTTP API and CLI), with the same inputs and the same normalized answer. */
import { api, cli } from "./teams-world";
import type { Outcome } from "./teams-world";

type Who = { key: string };
type Opts = Record<string, string | number | boolean | undefined>;
export type EventIn = {
  title?: string;
  start?: string;
  end?: string;
  allDay?: boolean;
  repeat?: string;
  guests?: string[];
  clearGuests?: boolean;
  location?: string;
  notes?: string;
  agent?: string;
};
export type TaskIn = {
  list?: string;
  title?: string;
  notes?: string;
  assignee?: string | null;
  due?: string | null;
  status?: string;
  priority?: string;
  agent?: string;
};

export type PlanningSurface = {
  name: "api" | "cli";
  events: (who: Who, o?: Opts) => Promise<Outcome>;
  event: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  createEvent: (who: Who, i: EventIn) => Promise<Outcome>;
  updateEvent: (who: Who, id: string, i: EventIn) => Promise<Outcome>;
  deleteEvent: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  respond: (who: Who, id: string, response: string, agent?: string) => Promise<Outcome>;
  invitations: (who: Who, o?: Opts) => Promise<Outcome>;
  deadlines: (who: Who, o?: Opts) => Promise<Outcome>;
  /** A guest outside the workspace, on its private link: no key, no membership. `link` is the whole link from the email. */
  guestView: (link: string) => Promise<Outcome>;
  guestAnswer: (link: string, response?: string) => Promise<Outcome>;
  lists: (who: Who, agent?: string) => Promise<Outcome>;
  list: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  createList: (who: Who, i: { name?: string; team?: string; agent?: string }) => Promise<Outcome>;
  renameList: (who: Who, id: string, name: string, agent?: string) => Promise<Outcome>;
  deleteList: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  teams: (who: Who, agent?: string) => Promise<Outcome>;
  tasks: (who: Who, o?: Opts) => Promise<Outcome>;
  task: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  createTask: (who: Who, i: TaskIn) => Promise<Outcome>;
  updateTask: (who: Who, id: string, i: TaskIn) => Promise<Outcome>;
  done: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  reopen: (who: Who, id: string, agent?: string) => Promise<Outcome>;
  deleteTask: (who: Who, id: string, agent?: string) => Promise<Outcome>;
};

const qs = (o: Opts): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined) q.set(k, String(v));
  return q.size > 0 ? `?${q}` : "";
};
const e = encodeURIComponent;
const NO_KEY = { key: "" };
const tokenOf = (link: string): string => link.split("/").pop()!;
const flags = (o: Opts): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v === undefined || v === false ? [] : v === true ? [`--${k}`] : [`--${k}`, String(v)],
  );
const clean = (o: Record<string, unknown>): Record<string, unknown> =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** The option names of the API (camel case) as the CLI flags (kebab case). */
const kebab = (o: Opts): Record<string, string | number | boolean | undefined> =>
  Object.fromEntries(
    Object.entries(o).map(([k, v]) => [k.replaceAll(/[A-Z]/g, (m) => `-${m.toLowerCase()}`), v]),
  );

const eventBody = (i: EventIn): Record<string, unknown> =>
  clean({
    title: i.title,
    start: i.start,
    end: i.end,
    allDay: i.allDay,
    repeat: i.repeat,
    guests: i.clearGuests ? [] : i.guests,
    location: i.location,
    notes: i.notes,
  });
const taskBody = (i: TaskIn): Record<string, unknown> =>
  clean({
    title: i.title,
    notes: i.notes,
    assignee: i.assignee,
    dueDate: i.due,
    status: i.status,
    priority: i.priority,
  });

export const apiPlanning: PlanningSurface = {
  name: "api",
  events: (who, o = {}) => api(who, "GET", `/v1/calendar/events${qs(o)}`),
  event: (who, id, agent) => api(who, "GET", `/v1/calendar/events/${e(id)}${qs({ agent })}`),
  createEvent: (who, i) =>
    api(who, "POST", `/v1/calendar/events${qs({ agent: i.agent })}`, eventBody(i)),
  updateEvent: (who, id, i) =>
    api(who, "PATCH", `/v1/calendar/events/${e(id)}${qs({ agent: i.agent })}`, eventBody(i)),
  deleteEvent: (who, id, agent) =>
    api(who, "DELETE", `/v1/calendar/events/${e(id)}${qs({ agent })}`),
  respond: (who, id, response, agent) =>
    api(who, "POST", `/v1/calendar/events/${e(id)}/respond${qs({ agent })}`, { response }),
  invitations: (who, o = {}) => api(who, "GET", `/v1/calendar/invitations${qs(o)}`),
  deadlines: (who, o = {}) => api(who, "GET", `/v1/calendar/task-deadlines${qs(o)}`),
  guestView: (link) => api(NO_KEY, "GET", `/v1/calendar/rsvp/${e(tokenOf(link))}`),
  guestAnswer: (link, response) =>
    api(NO_KEY, "POST", `/v1/calendar/rsvp/${e(tokenOf(link))}`, { response }),
  lists: (who, agent) => api(who, "GET", `/v1/tasks/lists${qs({ agent })}`),
  list: (who, id, agent) => api(who, "GET", `/v1/tasks/lists/${e(id)}${qs({ agent })}`),
  createList: (who, i) =>
    api(
      who,
      "POST",
      `/v1/tasks/lists${qs({ agent: i.agent })}`,
      clean({ name: i.name, team: i.team }),
    ),
  renameList: (who, id, name, agent) =>
    api(who, "PATCH", `/v1/tasks/lists/${e(id)}${qs({ agent })}`, { name }),
  deleteList: (who, id, agent) => api(who, "DELETE", `/v1/tasks/lists/${e(id)}${qs({ agent })}`),
  teams: (who, agent) => api(who, "GET", `/v1/tasks/teams${qs({ agent })}`),
  tasks: (who, o = {}) => api(who, "GET", `/v1/tasks${qs(o)}`),
  task: (who, id, agent) => api(who, "GET", `/v1/tasks/${e(id)}${qs({ agent })}`),
  createTask: (who, i) =>
    api(who, "POST", `/v1/tasks${qs({ agent: i.agent })}`, { list: i.list, ...taskBody(i) }),
  updateTask: (who, id, i) =>
    api(who, "PATCH", `/v1/tasks/${e(id)}${qs({ agent: i.agent })}`, taskBody(i)),
  done: (who, id, agent) =>
    api(who, "PATCH", `/v1/tasks/${e(id)}${qs({ agent })}`, { status: "done" }),
  reopen: (who, id, agent) =>
    api(who, "PATCH", `/v1/tasks/${e(id)}${qs({ agent })}`, { status: "todo" }),
  deleteTask: (who, id, agent) => api(who, "DELETE", `/v1/tasks/${e(id)}${qs({ agent })}`),
};

const eventFlags = (i: EventIn): string[] => [
  ...flags({
    agent: i.agent,
    title: i.title,
    start: i.start,
    end: i.end,
    repeat: i.repeat,
    location: i.location,
    notes: i.notes,
    "clear-guests": i.clearGuests,
  }),
  ...(i.allDay === undefined ? [] : [i.allDay ? "--all-day" : "--no-all-day"]),
  ...(i.guests && !i.clearGuests ? i.guests.flatMap((g) => ["--guest", g]) : []),
];
const none = (v: string | null | undefined): string | undefined => (v === null ? "none" : v);
const taskFlags = (i: TaskIn): string[] =>
  flags({
    agent: i.agent,
    title: i.title,
    notes: i.notes,
    assignee: none(i.assignee),
    due: none(i.due),
    status: i.status,
    priority: i.priority,
  });

export const cliPlanning: PlanningSurface = {
  name: "cli",
  events: (who, o = {}) => cli(who, "calendar", "events", "list", ...flags(kebab(o))),
  event: (who, id, agent) => cli(who, "calendar", "events", "get", id, ...flags({ agent })),
  createEvent: (who, i) => cli(who, "calendar", "events", "create", ...eventFlags(i)),
  updateEvent: (who, id, i) => cli(who, "calendar", "events", "update", id, ...eventFlags(i)),
  deleteEvent: (who, id, agent) =>
    cli(who, "calendar", "events", "delete", id, ...flags({ agent })),
  respond: (who, id, response, agent) =>
    cli(who, "calendar", "events", "respond", id, ...flags({ agent, response })),
  invitations: (who, o = {}) => cli(who, "calendar", "invitations", ...flags(kebab(o))),
  deadlines: (who, o = {}) => cli(who, "calendar", "deadlines", ...flags(kebab(o))),
  guestView: (link) => cli(NO_KEY, "calendar", "rsvp", "view", link),
  guestAnswer: (link, response) =>
    cli(NO_KEY, "calendar", "rsvp", "answer", link, ...flags({ response })),
  lists: (who, agent) => cli(who, "tasks", "lists", "list", ...flags({ agent })),
  list: (who, id, agent) => cli(who, "tasks", "lists", "get", id, ...flags({ agent })),
  createList: (who, i) =>
    cli(who, "tasks", "lists", "create", ...flags({ agent: i.agent, name: i.name, team: i.team })),
  renameList: (who, id, name, agent) =>
    cli(who, "tasks", "lists", "update", id, ...flags({ agent, name })),
  deleteList: (who, id, agent) =>
    cli(who, "tasks", "lists", "delete", id, ...flags({ agent }), "--yes"),
  teams: (who, agent) => cli(who, "tasks", "teams", ...flags({ agent })),
  tasks: (who, o = {}) => cli(who, "tasks", "list", ...flags(kebab(o))),
  task: (who, id, agent) => cli(who, "tasks", "get", id, ...flags({ agent })),
  createTask: (who, i) => cli(who, "tasks", "create", ...flags({ list: i.list }), ...taskFlags(i)),
  updateTask: (who, id, i) => cli(who, "tasks", "update", id, ...taskFlags(i)),
  done: (who, id, agent) => cli(who, "tasks", "done", id, ...flags({ agent })),
  reopen: (who, id, agent) => cli(who, "tasks", "reopen", id, ...flags({ agent })),
  deleteTask: (who, id, agent) => cli(who, "tasks", "delete", id, ...flags({ agent })),
};

export const planningSurfaces = [apiPlanning, cliPlanning];
