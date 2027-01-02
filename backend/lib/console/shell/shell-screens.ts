import type { AgentCreation, Console } from "@/lib/console/types";

import { NO_STATS } from "../../home";
import { searchText } from "../../inbox/search-text";
import { mailDeliveryOn } from "../mail-delivery-on";

export type ShellRequest = {
  console: Console;
  /** The agent the person acts as, on the screens that need one. */
  agent: string | null;
  admin: boolean;
  creation: AgentCreation | null;
  query: Partial<Record<string, string>>;
  param: (name: string) => string | undefined;
};
export type ShellProps = Record<string, unknown> & { console: Console };
type Screen = (request: ShellRequest) => ShellProps;

const MAX_SEARCH = 200;
const MAX_SCOPE = 600;

/** A query value that is missing or empty says nothing. */
const given = (value: string | undefined): string | null =>
  value === undefined || value === "" ? null : value;

const planning: Screen = ({ console, agent, admin, query }) => ({
  console,
  agent,
  canWrite: admin,
  deadlines: query.tasks === "1",
  list: query.list ?? null,
  task: query.task ?? null,
});

/** The empty screens at a fixed address; each loads its own sections afterwards. */
export const SHELL_SCREENS: ReadonlyMap<string, Screen> = new Map<string, Screen>([
  [
    "/",
    ({ console, creation }) => ({
      console,
      home: { ...NO_STATS, agentCount: 0, deliveryOn: mailDeliveryOn(), creation },
    }),
  ],
  [
    "/agents",
    ({ console, creation, query }) => ({
      console,
      agents: [],
      creation,
      initial: {
        team: given(query.team),
        view: query.view === "list" ? "list" : "cards",
        q: query.q ?? "",
      },
    }),
  ],
  ["/org-chart", ({ console }) => ({ console, agents: [] })],
  [
    "/settings",
    ({ console, query }) => ({
      console,
      settings: { members: null, apiKeys: null, domain: null, audit: [] },
      openOn: query.panel,
    }),
  ],
  [
    "/inbox",
    ({ console, query }) => ({
      console,
      message: query.message,
      inbox: {
        q: searchText(query.q),
        agentFilter: given(query.agent),
        agents: [],
        messages: [],
        selected: null,
        next: null,
        deliveryOn: mailDeliveryOn(),
      },
    }),
  ],
  [
    "/keys",
    ({ console, admin }) => ({
      console,
      access: admin && console.workspaceName !== null ? { people: [], keys: [] } : null,
    }),
  ],
  ["/tasks", planning],
  ["/calendar", planning],
  ["/drive", ({ console, agent }) => ({ console, agent })],
  [
    "/databases",
    ({ console, agent, query }) => ({
      console,
      agent,
      database: query.database ?? null,
      table: query.table ?? null,
      row: query.row ?? null,
    }),
  ],
  [
    "/search",
    ({ console, query }) => ({
      console,
      q: (query.q ?? "").slice(0, MAX_SEARCH),
      scope: (query.in ?? "").slice(0, MAX_SCOPE),
    }),
  ],
]);
