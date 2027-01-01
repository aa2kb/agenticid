import { queryOf } from "../../../support/query-of";
import { api } from "../../../support/teams-world";
import type { AgentFilter, InvitationFilter, NewAgent, Surface, TeamFilter } from "./surface";

const escape = encodeURIComponent;
const teamPath = (team: string): string => `/v1/teams/${escape(team)}`;
const agentPath = (agent: string): string => `/v1/agents/${escape(agent)}`;

const teamQuery = ({ mine, ...filter }: TeamFilter): string =>
  queryOf({ ...filter, mine: mine === true ? "1" : undefined });
const invitationQuery = ({ team, ...filter }: InvitationFilter): string =>
  queryOf({ ...filter, teamId: team });
const agentQuery = ({ team, ...filter }: AgentFilter): string =>
  queryOf({ ...filter, teamId: team });

// JSON leaves an option out of the body when it is undefined.
const agentBody = ({ name, teams, ...agent }: NewAgent): Record<string, unknown> => ({
  ...agent,
  displayName: name,
  teamIds: teams,
});

/** Each team operation through the HTTP API. */
export const viaApi: Surface = {
  name: "api",
  createTeam: async (who, { owner, ...team }) =>
    api(who, "POST", "/v1/teams", { ...team, ownerId: owner }),
  listTeams: async (who, filter = {}) => api(who, "GET", `/v1/teams${teamQuery(filter)}`),
  getTeam: async (who, team) => api(who, "GET", teamPath(team)),
  updateTeam: async (who, team, input) => api(who, "PATCH", teamPath(team), input),
  members: async (who, team, filter = {}) =>
    api(who, "GET", `${teamPath(team)}/members${queryOf(filter)}`),
  setRole: async (who, team, { agent, role }) =>
    api(who, "PATCH", `${teamPath(team)}/members/${escape(agent)}`, { role }),
  removeMember: async (who, team, agent) =>
    api(who, "DELETE", `${teamPath(team)}/members/${escape(agent)}`),
  leave: async (who, team) => api(who, "POST", `${teamPath(team)}/leave`),
  invite: async (who, team, { agent, message }) =>
    api(who, "POST", `${teamPath(team)}/invitations`, { agentId: agent, message }),
  invitations: async (who, filter = {}) =>
    api(who, "GET", `/v1/invitations${invitationQuery(filter)}`),
  invitation: async (who, id) => api(who, "GET", `/v1/invitations/${escape(id)}`),
  answer: async (who, verb, id) => api(who, "POST", `/v1/invitations/${escape(id)}/${verb}`),
  transfer: async (who, team, agent) =>
    api(who, "POST", `${teamPath(team)}/transfer`, { agentId: agent }),
  archive: async (who, team) => api(who, "POST", `${teamPath(team)}/archive`),
  restore: async (who, team, owner) =>
    api(who, "POST", `${teamPath(team)}/restore`, { ownerId: owner }),
  activity: async (who, team, filter = {}) =>
    api(who, "GET", `${teamPath(team)}/activity${queryOf(filter)}`),
  agents: async (who, filter = {}) => api(who, "GET", `/v1/agents${agentQuery(filter)}`),
  createAgent: async (who, agent) => api(who, "POST", "/v1/agents", agentBody(agent)),
  deactivateAgent: async (who, agent) => api(who, "DELETE", agentPath(agent)),
  reactivateAgent: async (who, agent) => api(who, "POST", `${agentPath(agent)}/reactivate`),
  profile: async (who, agent) => api(who, "GET", `${agentPath(agent)}/profile`),
  agentActivity: async (who, agent, filter = {}) =>
    api(who, "GET", `${agentPath(agent)}/activity${queryOf(filter)}`),
  event: async (who, agent, id) => api(who, "GET", `${agentPath(agent)}/activity/${escape(id)}`),
  setAvatar: async (who, agent, avatar) => api(who, "PUT", `${agentPath(agent)}/avatar`, avatar),
  randomizeAvatar: async (who, agent) => api(who, "POST", `${agentPath(agent)}/avatar/randomize`),
};
