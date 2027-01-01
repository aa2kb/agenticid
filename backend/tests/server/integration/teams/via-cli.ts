import { cliFlags } from "../../../support/cli-flags";
import { cli } from "../../../support/teams-world";
import type { NewAgent, Surface } from "./surface";

const avatarFlags = ({ shape, eyes, color }: NonNullable<NewAgent["avatar"]>): string[] =>
  cliFlags({ "avatar-shape": shape, "avatar-eyes": eyes, "avatar-color": color });

const agentFlags = ({ slug, name, teams, avatar = {}, canCreateTeams }: NewAgent): string[] => [
  ...cliFlags({ slug, name, teams: teams?.join(",") }),
  ...avatarFlags(avatar),
  ...cliFlags({
    "can-create-teams": canCreateTeams === true,
    "no-can-create-teams": canCreateTeams === false,
  }),
];

/** Each team operation through the real command line. */
export const viaCli: Surface = {
  name: "cli",
  createTeam: async (who, team) => cli(who, "teams", "create", ...cliFlags(team)),
  listTeams: async (who, filter = {}) => cli(who, "teams", "list", ...cliFlags(filter)),
  getTeam: async (who, team) => cli(who, "teams", "get", team),
  updateTeam: async (who, team, input) => cli(who, "teams", "update", team, ...cliFlags(input)),
  members: async (who, team, filter = {}) =>
    cli(who, "teams", "members", "list", team, ...cliFlags(filter)),
  setRole: async (who, team, { agent, role }) =>
    cli(who, "teams", "members", "role", team, agent, "--role", role),
  removeMember: async (who, team, agent) => cli(who, "teams", "members", "remove", team, agent),
  leave: async (who, team) => cli(who, "teams", "leave", team),
  invite: async (who, team, { agent, message }) =>
    cli(who, "teams", "invite", team, agent, ...cliFlags({ message })),
  invitations: async (who, filter = {}) =>
    cli(who, "teams", "invitations", "list", ...cliFlags(filter)),
  invitation: async (who, id) => cli(who, "teams", "invitations", "get", id),
  answer: async (who, verb, id) => cli(who, "teams", "invitations", verb, id),
  transfer: async (who, team, agent) => cli(who, "teams", "transfer", team, agent, "--yes"),
  archive: async (who, team) => cli(who, "teams", "archive", team),
  restore: async (who, team, owner) => cli(who, "teams", "restore", team, ...cliFlags({ owner })),
  activity: async (who, team, filter = {}) =>
    cli(who, "teams", "activity", team, ...cliFlags(filter)),
  agents: async (who, filter = {}) => cli(who, "agents", "list", ...cliFlags(filter)),
  createAgent: async (who, agent) => cli(who, "agents", "create", ...agentFlags(agent)),
  deactivateAgent: async (who, agent) => cli(who, "agents", "deactivate", agent, "--yes"),
  reactivateAgent: async (who, agent) => cli(who, "agents", "reactivate", agent),
  profile: async (who, agent) => cli(who, "agents", "profile", agent),
  agentActivity: async (who, agent, filter = {}) =>
    cli(who, "agents", "activity", agent, ...cliFlags(filter)),
  event: async (who, agent, id) => cli(who, "agents", "event", agent, id),
  setAvatar: async (who, agent, avatar) =>
    cli(who, "agents", "avatar", "set", agent, ...avatarFlags(avatar)),
  randomizeAvatar: async (who, agent) => cli(who, "agents", "avatar", "randomize", agent),
};
