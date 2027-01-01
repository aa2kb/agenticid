/** Every team operation once per interface, with the same inputs and the same normalized answer. */
import { api, cli } from "./teams-world";
import type { Outcome, Person } from "./teams-world";

type Who = { key: string };
export type Surface = {
  name: "api" | "cli";
  createTeam: (
    who: Who,
    input: { name: string; description?: string; owner?: string },
  ) => Promise<Outcome>;
  listTeams: (
    who: Who,
    opts?: { q?: string; status?: string; mine?: boolean; limit?: number; cursor?: string },
  ) => Promise<Outcome>;
  getTeam: (who: Who, team: string) => Promise<Outcome>;
  updateTeam: (
    who: Who,
    team: string,
    input: { name?: string; description?: string },
  ) => Promise<Outcome>;
  members: (
    who: Who,
    team: string,
    opts?: { q?: string; limit?: number; cursor?: string | undefined },
  ) => Promise<Outcome>;
  setRole: (who: Who, team: string, agent: string, role: string) => Promise<Outcome>;
  removeMember: (who: Who, team: string, agent: string) => Promise<Outcome>;
  leave: (who: Who, team: string) => Promise<Outcome>;
  invite: (who: Who, team: string, agent: string, message?: string) => Promise<Outcome>;
  invitations: (
    who: Who,
    opts?: { direction?: string; status?: string; team?: string; limit?: number; cursor?: string },
  ) => Promise<Outcome>;
  invitation: (who: Who, id: string) => Promise<Outcome>;
  answer: (who: Who, verb: "accept" | "decline" | "revoke", id: string) => Promise<Outcome>;
  transfer: (who: Who, team: string, agent: string) => Promise<Outcome>;
  archive: (who: Who, team: string) => Promise<Outcome>;
  restore: (who: Who, team: string, owner?: string) => Promise<Outcome>;
  activity: (
    who: Who,
    team: string,
    opts?: {
      action?: string;
      actor?: string;
      since?: string;
      until?: string;
      limit?: number;
      cursor?: string;
    },
  ) => Promise<Outcome>;
  agents: (
    who: Who,
    opts?: { q?: string; team?: string; status?: string; limit?: number; cursor?: string },
  ) => Promise<Outcome>;
  createAgent: (
    who: Who,
    input: {
      slug: string;
      name: string;
      teams?: string[];
      avatar?: { shape?: string; eyes?: string; color?: string };
      canCreateTeams?: boolean;
    },
  ) => Promise<Outcome>;
  deactivateAgent: (who: Who, agent: string) => Promise<Outcome>;
  reactivateAgent: (who: Who, agent: string) => Promise<Outcome>;
  profile: (who: Who, agent: string) => Promise<Outcome>;
  agentActivity: (
    who: Who,
    agent: string,
    opts?: { type?: string; limit?: number; cursor?: string },
  ) => Promise<Outcome>;
  event: (who: Who, agent: string, eventId: string) => Promise<Outcome>;
  setAvatar: (
    who: Who,
    agent: string,
    avatar: { shape?: string; eyes?: string; color?: string },
  ) => Promise<Outcome>;
  randomizeAvatar: (who: Who, agent: string) => Promise<Outcome>;
};

const qs = (o: Record<string, string | number | boolean | undefined>): string => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(o)) if (v !== undefined) q.set(k, String(v));
  return q.size > 0 ? `?${q}` : "";
};
const e = encodeURIComponent;

/** Flags for a cli call: pairs, skipping the undefined ones. */
const flags = (o: Record<string, string | number | boolean | undefined>): string[] =>
  Object.entries(o).flatMap(([k, v]) =>
    v === undefined || v === false ? [] : v === true ? [`--${k}`] : [`--${k}`, String(v)],
  );

export const apiSurface: Surface = {
  name: "api",
  createTeam: (who, i) =>
    api(who, "POST", "/v1/teams", {
      name: i.name,
      ...(i.description === undefined ? {} : { description: i.description }),
      ...(i.owner ? { ownerId: i.owner } : {}),
    }),
  listTeams: (who, o = {}) =>
    api(
      who,
      "GET",
      `/v1/teams${qs({ q: o.q, status: o.status, mine: o.mine ? "1" : undefined, limit: o.limit, cursor: o.cursor })}`,
    ),
  getTeam: (who, t) => api(who, "GET", `/v1/teams/${e(t)}`),
  updateTeam: (who, t, i) => api(who, "PATCH", `/v1/teams/${e(t)}`, i),
  members: (who, t, o = {}) => api(who, "GET", `/v1/teams/${e(t)}/members${qs(o)}`),
  setRole: (who, t, a, role) => api(who, "PATCH", `/v1/teams/${e(t)}/members/${e(a)}`, { role }),
  removeMember: (who, t, a) => api(who, "DELETE", `/v1/teams/${e(t)}/members/${e(a)}`),
  leave: (who, t) => api(who, "POST", `/v1/teams/${e(t)}/leave`),
  invite: (who, t, a, message) =>
    api(who, "POST", `/v1/teams/${e(t)}/invitations`, {
      agentId: a,
      ...(message === undefined ? {} : { message }),
    }),
  invitations: (who, o = {}) =>
    api(
      who,
      "GET",
      `/v1/invitations${qs({ direction: o.direction, status: o.status, teamId: o.team, limit: o.limit, cursor: o.cursor })}`,
    ),
  invitation: (who, id) => api(who, "GET", `/v1/invitations/${e(id)}`),
  answer: (who, verb, id) => api(who, "POST", `/v1/invitations/${e(id)}/${verb}`),
  transfer: (who, t, a) => api(who, "POST", `/v1/teams/${e(t)}/transfer`, { agentId: a }),
  archive: (who, t) => api(who, "POST", `/v1/teams/${e(t)}/archive`),
  restore: (who, t, owner) =>
    api(who, "POST", `/v1/teams/${e(t)}/restore`, owner ? { ownerId: owner } : {}),
  activity: (who, t, o = {}) => api(who, "GET", `/v1/teams/${e(t)}/activity${qs(o)}`),
  agents: (who, o = {}) =>
    api(
      who,
      "GET",
      `/v1/agents${qs({ q: o.q, teamId: o.team, status: o.status, limit: o.limit, cursor: o.cursor })}`,
    ),
  createAgent: (who, i) =>
    api(who, "POST", "/v1/agents", {
      slug: i.slug,
      displayName: i.name,
      ...(i.teams ? { teamIds: i.teams } : {}),
      ...(i.avatar ? { avatar: i.avatar } : {}),
      ...(i.canCreateTeams === undefined ? {} : { canCreateTeams: i.canCreateTeams }),
    }),
  deactivateAgent: (who, a) => api(who, "DELETE", `/v1/agents/${e(a)}`),
  reactivateAgent: (who, a) => api(who, "POST", `/v1/agents/${e(a)}/reactivate`),
  profile: (who, a) => api(who, "GET", `/v1/agents/${e(a)}/profile`),
  agentActivity: (who, a, o = {}) => api(who, "GET", `/v1/agents/${e(a)}/activity${qs(o)}`),
  event: (who, a, id) => api(who, "GET", `/v1/agents/${e(a)}/activity/${e(id)}`),
  setAvatar: (who, a, avatar) => api(who, "PUT", `/v1/agents/${e(a)}/avatar`, avatar),
  randomizeAvatar: (who, a) => api(who, "POST", `/v1/agents/${e(a)}/avatar/randomize`),
};

export const cliSurface: Surface = {
  name: "cli",
  createTeam: (who, i) =>
    cli(
      who,
      "teams",
      "create",
      ...flags({ name: i.name, description: i.description, owner: i.owner }),
    ),
  listTeams: (who, o = {}) =>
    cli(
      who,
      "teams",
      "list",
      ...flags({ q: o.q, status: o.status, mine: o.mine, limit: o.limit, cursor: o.cursor }),
    ),
  getTeam: (who, t) => cli(who, "teams", "get", t),
  updateTeam: (who, t, i) => cli(who, "teams", "update", t, ...flags(i)),
  members: (who, t, o = {}) => cli(who, "teams", "members", "list", t, ...flags(o)),
  setRole: (who, t, a, role) => cli(who, "teams", "members", "role", t, a, "--role", role),
  removeMember: (who, t, a) => cli(who, "teams", "members", "remove", t, a),
  leave: (who, t) => cli(who, "teams", "leave", t),
  invite: (who, t, a, message) => cli(who, "teams", "invite", t, a, ...flags({ message })),
  invitations: (who, o = {}) => cli(who, "teams", "invitations", "list", ...flags(o)),
  invitation: (who, id) => cli(who, "teams", "invitations", "get", id),
  answer: (who, verb, id) => cli(who, "teams", "invitations", verb, id),
  transfer: (who, t, a) => cli(who, "teams", "transfer", t, a, "--yes"),
  archive: (who, t) => cli(who, "teams", "archive", t),
  restore: (who, t, owner) => cli(who, "teams", "restore", t, ...flags({ owner })),
  activity: (who, t, o = {}) => cli(who, "teams", "activity", t, ...flags(o)),
  agents: (who, o = {}) => cli(who, "agents", "list", ...flags(o)),
  createAgent: (who, i) =>
    cli(
      who,
      "agents",
      "create",
      ...flags({
        slug: i.slug,
        name: i.name,
        teams: i.teams?.join(","),
        "avatar-shape": i.avatar?.shape,
        "avatar-eyes": i.avatar?.eyes,
        "avatar-color": i.avatar?.color,
      }),
      ...(i.canCreateTeams === undefined
        ? []
        : [i.canCreateTeams ? "--can-create-teams" : "--no-can-create-teams"]),
    ),
  deactivateAgent: (who, a) => cli(who, "agents", "deactivate", a, "--yes"),
  reactivateAgent: (who, a) => cli(who, "agents", "reactivate", a),
  profile: (who, a) => cli(who, "agents", "profile", a),
  agentActivity: (who, a, o = {}) => cli(who, "agents", "activity", a, ...flags(o)),
  event: (who, a, id) => cli(who, "agents", "event", a, id),
  setAvatar: (who, a, v) =>
    cli(
      who,
      "agents",
      "avatar",
      "set",
      a,
      ...flags({ "avatar-shape": v.shape, "avatar-eyes": v.eyes, "avatar-color": v.color }),
    ),
  randomizeAvatar: (who, a) => cli(who, "agents", "avatar", "randomize", a),
};

export const surfaces: Surface[] = [apiSurface, cliSurface];
export type { Person };
