/** URLs of the console screens, the same for the signed-in console and the sample one. */
import type { Console } from "./types";

const PREVIEW_BASE = "/preview/agentframe-app";

type Query = Record<string, string | null | undefined>;
type ScreenPath =
  | Console["basePath"]
  | "/app/drive"
  | "/app/calendar"
  | "/app/tasks"
  | "/app/databases"
  | "/app/repositories"
  | `/app/repositories/${string}`
  | "/app/search"
  | "/preview/agentframe-app/search"
  | "/preview/agentframe-app/databases"
  | "/preview/agentframe-app/drive"
  | "/preview/agentframe-app/calendar"
  | "/preview/agentframe-app/tasks"
  | `${Console["basePath"]}/${"agents" | "org-chart" | "inbox" | "webhooks" | "settings"}`;
export type ScreenHref = ScreenPath | `${ScreenPath}?${string}`;

function withQuery(path: ScreenPath, query: Query): ScreenHref {
  const params = new URLSearchParams(Object.entries(query).filter((e): e is [string, string] => Boolean(e[1])));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

export const inboxHref = (console: Console, query: { agent?: string | null; q?: string | null; message?: string | null } = {}) =>
  withQuery(`${console.basePath}/inbox`, query);
/** Drive is live-only: there is no sample /demo/drive, so its address is the signed-in one (or the design preview's, on sample data). */
export const driveHref = (console: Console, query: { agent?: string | null } = {}) =>
  withQuery(console.basePath === PREVIEW_BASE ? "/preview/agentframe-app/drive" : "/app/drive", query);
/** Calendar and Tasks are live-only like Drive. `agent` is whose calendar or tasks; `list` opens a task list. */
export const calendarHref = (console: Console, query: { agent?: string | null; tasks?: "1" | null } = {}) =>
  withQuery(console.basePath === PREVIEW_BASE ? "/preview/agentframe-app/calendar" : "/app/calendar", query);
export const tasksHref = (console: Console, query: { agent?: string | null; list?: string | null; task?: string | null } = {}) =>
  withQuery(console.basePath === PREVIEW_BASE ? "/preview/agentframe-app/tasks" : "/app/tasks", query);
/** Databases is live-only like Drive. `database`, `table` and `row` open that database, table or row. */
export const databasesHref = (console: Console, query: { agent?: string | null; database?: string | null; table?: string | null; row?: string | null } = {}) =>
  withQuery(console.basePath === PREVIEW_BASE ? "/preview/agentframe-app/databases" : "/app/databases", query);
/** Repositories is live-only like Drive; `id` is a repository's permanent page. */
export const repositoriesHref = (): ScreenHref => "/app/repositories";
export const repositoryHref = (_console: Console, id: string): ScreenHref => `/app/repositories/${encodeURIComponent(id)}`;
/** `q` is the query and `in` the scope, so Back from a result brings both back. Pass the console to stay in the design preview. */
export const searchHref = (query: { q?: string | null; in?: string | null } = {}, console?: Console) =>
  withQuery(console?.basePath === PREVIEW_BASE ? "/preview/agentframe-app/search" : "/app/search", query);
export const homeHref = (console: Console): ScreenHref => console.basePath;
export const agentsHref = (console: Console): ScreenHref => `${console.basePath}/agents`;
export const agentHref = (console: Console, slug: string) => `${console.basePath}/agents/${encodeURIComponent(slug)}` as const;
export const orgChartHref = (console: Console): ScreenHref => `${console.basePath}/org-chart`;
export const settingsHref = (console: Console, query: { panel?: "audit" } = {}) => withQuery(`${console.basePath}/settings`, query);
export const webhooksHref = (console: Console, query: { message?: string | null } = {}) => withQuery(`${console.basePath}/webhooks`, query);

/** The id of an agent's link in the Agents list, where the keyboard goes after adding it. */
export const agentRowId = (slug: string) => `agent-row-${slug}`;
