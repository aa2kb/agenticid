import { queryOf } from "../../../support/query-of";
import { api } from "../../../support/teams-world";
import type { EventInput, PlanningSurface, TaskInput } from "./surface";

const NO_KEY = { key: "" };
const EVENTS = "/v1/calendar/events";
const LISTS = "/v1/tasks/lists";

const eventPath = (id: string, agent?: string): string =>
  `${EVENTS}/${encodeURIComponent(id)}${queryOf({ agent })}`;
const listPath = (id: string, agent?: string): string =>
  `${LISTS}/${encodeURIComponent(id)}${queryOf({ agent })}`;
const taskPath = (id: string, agent?: string): string =>
  `/v1/tasks/${encodeURIComponent(id)}${queryOf({ agent })}`;
const guestPath = (link: string): string =>
  `/v1/calendar/rsvp/${encodeURIComponent(link.slice(link.lastIndexOf("/") + 1))}`;

// JSON leaves an option out of the body when it is undefined.
const eventBody = ({
  agent: _agent,
  clearGuests,
  guests,
  ...event
}: EventInput): Record<string, unknown> => ({
  ...event,
  guests: clearGuests === true ? [] : guests,
});
const taskBody = ({ agent: _agent, due, ...task }: TaskInput): Record<string, unknown> => ({
  ...task,
  dueDate: due,
});

/** Each Calendar and Tasks operation through the HTTP API. */
export const viaApi: PlanningSurface = {
  name: "api",
  events: async (who, filter = {}) => api(who, "GET", `${EVENTS}${queryOf(filter)}`),
  event: async (who, id, agent) => api(who, "GET", eventPath(id, agent)),
  createEvent: async (who, event) =>
    api(who, "POST", `${EVENTS}${queryOf({ agent: event.agent })}`, eventBody(event)),
  updateEvent: async (who, id, event) =>
    api(who, "PATCH", eventPath(id, event.agent), eventBody(event)),
  deleteEvent: async (who, id, agent) => api(who, "DELETE", eventPath(id, agent)),
  respond: async (who, id, response) => api(who, "POST", `${eventPath(id)}/respond`, { response }),
  invitations: async (who, filter = {}) =>
    api(who, "GET", `/v1/calendar/invitations${queryOf(filter)}`),
  deadlines: async (who, filter = {}) =>
    api(who, "GET", `/v1/calendar/task-deadlines${queryOf(filter)}`),
  guestView: async (link) => api(NO_KEY, "GET", guestPath(link)),
  guestAnswer: async (link, response) => api(NO_KEY, "POST", guestPath(link), { response }),
  lists: async (who, agent) => api(who, "GET", `${LISTS}${queryOf({ agent })}`),
  list: async (who, id, agent) => api(who, "GET", listPath(id, agent)),
  createList: async (who, { agent, ...list }) =>
    api(who, "POST", `${LISTS}${queryOf({ agent })}`, list),
  renameList: async (who, id, name) => api(who, "PATCH", listPath(id), { name }),
  deleteList: async (who, id, agent) => api(who, "DELETE", listPath(id, agent)),
  teams: async (who, agent) => api(who, "GET", `/v1/tasks/teams${queryOf({ agent })}`),
  tasks: async (who, filter = {}) => api(who, "GET", `/v1/tasks${queryOf(filter)}`),
  task: async (who, id, agent) => api(who, "GET", taskPath(id, agent)),
  createTask: async (who, task) =>
    api(who, "POST", `/v1/tasks${queryOf({ agent: task.agent })}`, taskBody(task)),
  updateTask: async (who, id, task) => api(who, "PATCH", taskPath(id, task.agent), taskBody(task)),
  done: async (who, id, agent) => api(who, "PATCH", taskPath(id, agent), { status: "done" }),
  reopen: async (who, id, agent) => api(who, "PATCH", taskPath(id, agent), { status: "todo" }),
  deleteTask: async (who, id, agent) => api(who, "DELETE", taskPath(id, agent)),
};
