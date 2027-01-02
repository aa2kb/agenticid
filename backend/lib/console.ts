/** Data of the signed-in console pages: the session's workspace, then reads scoped to it. */
import type { User } from "@schema";
import { env } from "void/env";

import type {
  AgentCreation,
  AgentEntry,
  AgentRef,
  Console,
  HomeData,
  InboxData,
  SettingsData,
} from "@/lib/console/types";

import { listAudit } from "./audit";
import { homeStats, NO_STATS } from "./home";
import { listAgents } from "./inbox/list-agents";
import { listMessages } from "./inbox/list-messages";
import { readMessage } from "./inbox/read-message";
import { searchText } from "./inbox/search-text";
import { listConsoleKeys } from "./keys/list-console-keys";
import type { ApiKeyInfo } from "./keys/to-key-info";
import { ADMIN_ROLE } from "./session-claims";
import { workspaceSetup } from "./workspace-setup";
import { workspaceForOrg } from "./workspaces";
import type { Workspace } from "./workspaces";

export const mailDeliveryOn = (): boolean => env.MAIL_DELIVERY === "on";

const refs = (agents: AgentRef[]): AgentRef[] =>
  agents.map(({ slug, name, address, avatar }) => ({ slug, name, address, avatar }));

/** `known`: the workspace's agents, when the page has read them already. */
export async function liveConsole(
  user: User,
  workspace: Workspace | null,
  known?: AgentRef[],
): Promise<Console> {
  const agents = refs(known ?? (workspace ? await listAgents(workspace.id) : []));
  const name = `${user.firstName} ${user.lastName}`.trim();
  return {
    mode: "live",
    basePath: "",
    workspaceName: workspace?.name ?? null,
    ...(workspace?.clerkOrgId ? { orgId: workspace.clerkOrgId } : {}),
    account: { name: name || user.email, email: user.email },
    agents,
    ...(workspace ? {} : { setup: await workspaceSetup(user) }),
  };
}

export async function inboxPage(
  user: User,
  orgId: string | null,
  query: { agent?: string | undefined; message?: string | undefined; q?: string | undefined },
): Promise<{ console: Console; inbox: InboxData }> {
  const workspace = await workspaceForOrg(orgId);
  const inbox: InboxData = {
    agents: [],
    agentFilter: null,
    q: searchText(query.q),
    messages: [],
    next: null,
    selected: null,
    deliveryOn: mailDeliveryOn(),
  };
  if (workspace) {
    inbox.agents = refs(await listAgents(workspace.id));
    inbox.agentFilter = inbox.agents.find((a) => a.slug === query.agent)?.slug ?? null;
    Object.assign(
      inbox,
      await listMessages(workspace.id, { agentSlug: inbox.agentFilter, q: inbox.q }),
    );
    inbox.selected = query.message ? await readMessage(workspace.id, query.message) : null;
  }
  return { console: await liveConsole(user, workspace, inbox.agents), inbox };
}

/** Drive: which agent the person acts as (the one named in ?agent=, else the first); the files load from /api/drives. */
export async function drivePage(
  user: User,
  orgId: string | null,
  query: { agent?: string | undefined },
): Promise<{ console: Console; agent: string | null }> {
  const workspace = await workspaceForOrg(orgId);
  const agents: AgentRef[] = workspace ? refs(await listAgents(workspace.id)) : [];
  const agent = agents.find((a) => a.slug === query.agent)?.slug ?? agents[0]?.slug ?? null;
  return { console: await liveConsole(user, workspace, agents), agent };
}

/** Databases: which agent the person acts as (the one named in ?agent=, else the first), and what to open (?database=&table=&row=); the data loads from /api/databases. */
export async function databasePage(
  user: User,
  orgId: string | null,
  query: {
    agent?: string | undefined;
    database?: string | undefined;
    table?: string | undefined;
    row?: string | undefined;
  },
) {
  const base = await drivePage(user, orgId, query);
  return {
    ...base,
    database: query.database ?? null,
    table: query.table ?? null,
    row: query.row ?? null,
  };
}

/** Repositories: what the person owns and what is shared with them; the data loads from /api/repos as that person. */
export async function repositoriesPage(user: User, orgId: string | null) {
  return { console: await liveConsole(user, await workspaceForOrg(orgId)) };
}

/**
 * Calendar and Tasks: whose they are (the agent named in ?agent=, else the first); the data loads from /api/calendar and
 * /api/tasks. `tasks=1` opens the calendar with task deadlines on; `list` and `task` open a task list and a task.
 */
export async function planningPage(
  user: User,
  orgId: string | null,
  orgRole: string | null,
  query: {
    agent?: string | undefined;
    tasks?: string | undefined;
    list?: string | undefined;
    task?: string | undefined;
  },
) {
  const base = await drivePage(user, orgId, query);
  // Admins change calendars and tasks; other members read (the API checks again).
  return {
    ...base,
    canWrite: orgRole === ADMIN_ROLE,
    deadlines: query.tasks === "1",
    list: query.list ?? null,
    task: query.task ?? null,
  };
}

export async function agentsPage(user: User, orgId: string | null) {
  const workspace = await workspaceForOrg(orgId);
  const agents: AgentEntry[] = workspace ? await listAgents(workspace.id) : [];
  return { console: await liveConsole(user, workspace, agents), agents };
}

export const creationFor = (
  workspace: Workspace | null,
  orgRole: string | null,
): AgentCreation | null =>
  workspace && {
    allowed: orgRole === ADMIN_ROLE,
    suffix: `.${workspace.slug}@${workspace.mailDomain}`,
  };

/** The Agents screen: the list, and who may add to it (POST /api/agents checks again). */
export async function agentListPage(user: User, orgId: string | null, orgRole: string | null) {
  const workspace = await workspaceForOrg(orgId);
  const agents: AgentEntry[] = workspace ? await listAgents(workspace.id) : [];
  return {
    console: await liveConsole(user, workspace, agents),
    agents,
    creation: creationFor(workspace, orgRole),
  };
}

export async function webhooksPage(user: User, orgId: string | null) {
  const workspace = await workspaceForOrg(orgId);
  return { console: await liveConsole(user, workspace) };
}

/** Home: the workspace's numbers, and who may add the first agent. */
export async function homePage(user: User, orgId: string | null, orgRole: string | null) {
  const workspace = await workspaceForOrg(orgId);
  const agents = workspace ? await listAgents(workspace.id) : [];
  const home: HomeData = {
    ...(workspace ? await homeStats(workspace.id) : NO_STATS),
    agentCount: agents.length,
    deliveryOn: mailDeliveryOn(),
    creation: creationFor(workspace, orgRole),
  };
  return { console: await liveConsole(user, workspace, agents), home };
}

/** One agent of the session's workspace and its direct reports; `agent` is null for an unknown slug. */
export async function agentPage(
  user: User,
  orgId: string | null,
  orgRole: string | null,
  slug: string,
) {
  const { console, agents } = await agentsPage(user, orgId);
  const agent = agents.find((a) => a.slug === slug) ?? null;
  // Keys are for team admins only; everyone else gets `null` and no panel.
  const keys: ApiKeyInfo[] | null =
    agent && orgRole === ADMIN_ROLE
      ? await listConsoleKeys({ userId: user.id, orgId, orgRole }, slug)
      : null;
  return { console, agent, reports: agents.filter((a) => a.manager?.slug === slug), keys };
}

/** The domain and audit log are here. Live key management has its own admin-only page. */
export async function settingsPage(user: User, orgId: string | null) {
  const workspace = await workspaceForOrg(orgId);
  const settings: SettingsData = {
    members: null,
    apiKeys: null,
    domain: workspace && {
      name: workspace.mailDomain,
      addressPattern: `<agent>.${workspace.slug}@${workspace.mailDomain}`,
    },
    audit: workspace ? await listAudit(workspace.id) : [],
  };
  return { console: await liveConsole(user, workspace), settings };
}
