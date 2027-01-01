import { cliFlags } from "../../../support/cli-flags";
import { cli } from "../../../support/teams-world";
import type { EventInput, PlanningSurface, TaskInput } from "./surface";

const NO_KEY = { key: "" };

type Options = Parameters<typeof cliFlags>[0];

/** The option names of the API (camel case) as the CLI's flags (kebab case). */
const filterFlags = (filter: Options): string[] =>
  cliFlags(
    Object.fromEntries(
      Object.entries(filter).map(([key, value]) => [
        key.replaceAll(/[A-Z]/gu, (letter) => `-${letter.toLowerCase()}`),
        value,
      ]),
    ),
  );

const eventFlags = ({ allDay, clearGuests, guests = [], ...event }: EventInput): string[] => [
  ...cliFlags({
    ...event,
    "clear-guests": clearGuests,
    "all-day": allDay === true,
    "no-all-day": allDay === false,
  }),
  ...(clearGuests === true ? [] : guests.flatMap((guest) => ["--guest", guest])),
];

// The command line says "none" where the API takes null.
const taskFlags = ({ assignee, due, ...task }: TaskInput & { list?: string }): string[] =>
  cliFlags({
    ...task,
    assignee: assignee === null ? "none" : assignee,
    due: due === null ? "none" : due,
  });

/** Each Calendar and Tasks operation through the real command line. */
export const viaCli: PlanningSurface = {
  name: "cli",
  events: async (who, filter = {}) =>
    cli(who, "calendar", "events", "list", ...filterFlags(filter)),
  event: async (who, id, agent) =>
    cli(who, "calendar", "events", "get", id, ...cliFlags({ agent })),
  createEvent: async (who, event) => cli(who, "calendar", "events", "create", ...eventFlags(event)),
  updateEvent: async (who, id, event) =>
    cli(who, "calendar", "events", "update", id, ...eventFlags(event)),
  deleteEvent: async (who, id, agent) =>
    cli(who, "calendar", "events", "delete", id, ...cliFlags({ agent })),
  respond: async (who, id, response) =>
    cli(who, "calendar", "events", "respond", id, "--response", response),
  invitations: async (who, filter = {}) =>
    cli(who, "calendar", "invitations", ...filterFlags(filter)),
  deadlines: async (who, filter = {}) => cli(who, "calendar", "deadlines", ...filterFlags(filter)),
  guestView: async (link) => cli(NO_KEY, "calendar", "rsvp", "view", link),
  guestAnswer: async (link, response) =>
    cli(NO_KEY, "calendar", "rsvp", "answer", link, ...cliFlags({ response })),
  lists: async (who, agent) => cli(who, "tasks", "lists", "list", ...cliFlags({ agent })),
  list: async (who, id, agent) => cli(who, "tasks", "lists", "get", id, ...cliFlags({ agent })),
  createList: async (who, list) => cli(who, "tasks", "lists", "create", ...cliFlags(list)),
  renameList: async (who, id, name) => cli(who, "tasks", "lists", "update", id, "--name", name),
  deleteList: async (who, id, agent) =>
    cli(who, "tasks", "lists", "delete", id, ...cliFlags({ agent }), "--yes"),
  teams: async (who, agent) => cli(who, "tasks", "teams", ...cliFlags({ agent })),
  tasks: async (who, filter = {}) => cli(who, "tasks", "list", ...filterFlags(filter)),
  task: async (who, id, agent) => cli(who, "tasks", "get", id, ...cliFlags({ agent })),
  createTask: async (who, task) => cli(who, "tasks", "create", ...taskFlags(task)),
  updateTask: async (who, id, task) => cli(who, "tasks", "update", id, ...taskFlags(task)),
  done: async (who, id, agent) => cli(who, "tasks", "done", id, ...cliFlags({ agent })),
  reopen: async (who, id, agent) => cli(who, "tasks", "reopen", id, ...cliFlags({ agent })),
  deleteTask: async (who, id, agent) => cli(who, "tasks", "delete", id, ...cliFlags({ agent })),
};
