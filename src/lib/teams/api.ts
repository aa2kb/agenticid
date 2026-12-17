/** The browser's side of the Teams API: the console routes under /api (teams, invitations, agent profiles). */
import type { Avatar } from "@/lib/agent/avatar";
import type { TeamRole } from "./rules";

export class TeamsError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const failureText = (error: unknown): string => (error instanceof Error ? error.message : "Something went wrong. Try again.");

export type Abilities = { edit: boolean; invite: boolean; removeMembers: boolean; changeRoles: boolean; transfer: boolean; archive: boolean; restore: boolean; leave: boolean; viewActivity: boolean };
export type AgentStatus = "active" | "suspended" | "deactivated";
export type Person = { id: string; slug: string; name: string };

export type Team = {
  id: string;
  name: string;
  description: string;
  kind: "custom" | "all_agents";
  default: boolean;
  automatic: boolean;
  status: "active" | "archived";
  memberCount: number;
  owner: Person | null;
  role: TeamRole | null;
  can: Abilities;
  createdAt: string;
  updatedAt: string;
  archivedAt: string | null;
};

export type Member = { agentId: string; slug: string; name: string; title: string; status: AgentStatus; role: TeamRole; automatic: boolean; joinedAt: string; avatar: Avatar };

export type Invitation = {
  id: string;
  team: { id: string; name: string; description: string; status: "active" | "archived" };
  invitee: Person;
  invitedBy: { type: "agent" | "member"; id: string; name: string };
  role: "member";
  message: string;
  status: "pending" | "accepted" | "declined" | "revoked" | "invalidated" | "expired";
  createdAt: string;
  expiresAt: string;
  respondedAt: string | null;
  can: { accept: boolean; decline: boolean; revoke: boolean };
};

export type TeamActivity = {
  id: string;
  action: string;
  at: string;
  actor: { type: "agent" | "member" | "system"; id: string; name: string | null };
  subject: { id: string; name: string | null } | null;
  detail: Record<string, unknown>;
};

export type ActivityType = "email" | "file" | "team" | "calendar" | "tasks" | "database" | "repo" | "comment" | "search" | "profile";
export type ActivityEvent = {
  id: string;
  type: ActivityType;
  action: string;
  title: string;
  at: string;
  actor: { type: "agent" | "member" | "system"; id: string; name: string | null } | null;
  source: string | null;
  detail: Record<string, unknown>;
};

export type Profile = {
  agent: { id: string; slug: string; displayName: string; title: string; team: string; status: AgentStatus; address: string | null; avatar: Avatar; createdAt: string };
  teams: { id: string; name: string; kind: "custom" | "all_agents"; role: TeamRole; automatic: boolean; status: "active" | "archived" }[];
  counts: { all: number; email: number; files: number; teams: number; calendar: number; tasks: number; databases: number; repositories: number; comments: number; searches: number; profile: number };
  can: { editAvatar: boolean; viewEmail: boolean };
};

type Query = Record<string, string | number | null | undefined>;

export function withQuery(path: string, query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  const text = params.toString();
  return text ? `${path}?${text}` : path;
}

async function fail(response: Response): Promise<never> {
  let code = "error";
  let message = `Request failed (${response.status})`;
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    code = body.error?.code ?? code;
    message = body.error?.message ?? message;
  } catch {
    // Not JSON: keep the generic text.
  }
  throw new TeamsError(response.status, code, message);
}

export async function call<T>(path: string, init: { method?: string; body?: unknown; query?: Query; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(withQuery(path, init.query), {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!response.ok) return fail(response);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

const enc = encodeURIComponent;

export const teamsApi = {
  teams: (query: { q?: string; status?: "active" | "archived" | "all" }, signal?: AbortSignal) => call<{ teams: Team[]; next: string | null }>("/api/teams", { query: { ...query, limit: 100 }, signal }),
  team: (id: string, signal?: AbortSignal) => call<{ team: Team }>(`/api/teams/${enc(id)}`, { signal }),
  create: (input: { name: string; description: string; ownerId?: string }) => call<{ team: Team }>("/api/teams", { method: "POST", body: input }),
  update: (id: string, input: { name?: string; description?: string }) => call<{ team: Team }>(`/api/teams/${enc(id)}`, { method: "PATCH", body: input }),
  members: (id: string, query: { q?: string; cursor?: string | null; limit?: number }, signal?: AbortSignal) =>
    call<{ members: Member[]; next: string | null; total: number }>(`/api/teams/${enc(id)}/members`, { query, signal }),
  setRole: (id: string, agentId: string, role: "manager" | "member") => call<{ member: Member }>(`/api/teams/${enc(id)}/members/${enc(agentId)}`, { method: "PATCH", body: { role } }),
  remove: (id: string, agentId: string) => call<void>(`/api/teams/${enc(id)}/members/${enc(agentId)}`, { method: "DELETE" }),
  invite: (id: string, agentId: string, message: string) => call<{ invitation: Invitation }>(`/api/teams/${enc(id)}/invitations`, { method: "POST", body: { agentId, message } }),
  teamInvitations: (id: string, status: "pending" | "all", signal?: AbortSignal) => call<{ invitations: Invitation[]; next: string | null }>(`/api/teams/${enc(id)}/invitations`, { query: { status, limit: 100 }, signal }),
  /** `agent`: read as that agent (workspace admins), so its own invitations are the incoming ones. */
  invitations: (direction: "incoming" | "outgoing" | "all", agent?: string, signal?: AbortSignal) =>
    call<{ invitations: Invitation[]; next: string | null }>("/api/invitations", { query: { direction, status: "pending", limit: 100, agent }, signal }),
  answer: (id: string, action: "accept" | "decline" | "revoke", agent?: string) => call<{ invitation: Invitation }>(`/api/invitations/${enc(id)}/${action}`, { method: "POST", query: { agent } }),
  transfer: (id: string, agentId: string) => call<{ team: Team }>(`/api/teams/${enc(id)}/transfer`, { method: "POST", body: { agentId } }),
  archive: (id: string) => call<{ team: Team }>(`/api/teams/${enc(id)}/archive`, { method: "POST" }),
  restore: (id: string, ownerId?: string) => call<{ team: Team }>(`/api/teams/${enc(id)}/restore`, { method: "POST", body: ownerId ? { ownerId } : undefined }),
  activity: (id: string, query: { cursor?: string | null; limit?: number }, signal?: AbortSignal) => call<{ events: TeamActivity[]; next: string | null }>(`/api/teams/${enc(id)}/activity`, { query, signal }),
  profile: (slug: string, signal?: AbortSignal) => call<Profile>(`/api/agents/${enc(slug)}/profile`, { signal }),
  agentActivity: (slug: string, query: { type?: ActivityType | null; cursor?: string | null; limit?: number }, signal?: AbortSignal) =>
    call<{ events: ActivityEvent[]; next: string | null }>(`/api/agents/${enc(slug)}/activity`, { query, signal }),
  saveAvatar: (slug: string, avatar: Avatar) => call<{ avatar: Avatar }>(`/api/agents/${enc(slug)}/avatar`, { method: "PUT", body: avatar }),
};
