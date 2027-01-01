import type { Outcome } from "../../../support/teams-world";

type Who = { key: string };
type Options = Record<string, string | number | boolean | undefined>;
type Answer = Promise<Outcome>;

export type EventInput = {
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
export type TaskInput = {
  title?: string;
  notes?: string;
  assignee?: string | null;
  due?: string | null;
  status?: string;
  priority?: string;
  agent?: string;
};
type NewList = { name?: string; team?: string; agent?: string };

/** Every Calendar and Tasks operation, which the API and the CLI both offer with the same inputs and the same answers. */
export type PlanningSurface = {
  name: "api" | "cli";
  events: (who: Who, filter?: Options) => Answer;
  event: (who: Who, id: string, agent?: string) => Answer;
  createEvent: (who: Who, input: EventInput) => Answer;
  updateEvent: (who: Who, id: string, input: EventInput) => Answer;
  deleteEvent: (who: Who, id: string, agent?: string) => Answer;
  respond: (who: Who, id: string, response: string) => Answer;
  invitations: (who: Who, filter?: Options) => Answer;
  deadlines: (who: Who, filter?: Options) => Answer;
  /** A guest outside the workspace, on its private link: no key, no membership. `link` is the whole link from the email. */
  guestView: (link: string) => Answer;
  guestAnswer: (link: string, response?: string) => Answer;
  lists: (who: Who, agent?: string) => Answer;
  list: (who: Who, id: string, agent?: string) => Answer;
  createList: (who: Who, input: NewList) => Answer;
  renameList: (who: Who, id: string, name: string) => Answer;
  deleteList: (who: Who, id: string, agent?: string) => Answer;
  teams: (who: Who, agent?: string) => Answer;
  tasks: (who: Who, filter?: Options) => Answer;
  task: (who: Who, id: string, agent?: string) => Answer;
  createTask: (who: Who, input: TaskInput & { list?: string }) => Answer;
  updateTask: (who: Who, id: string, input: TaskInput) => Answer;
  done: (who: Who, id: string, agent?: string) => Answer;
  reopen: (who: Who, id: string, agent?: string) => Answer;
  deleteTask: (who: Who, id: string, agent?: string) => Answer;
};
