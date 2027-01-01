import type { Outcome } from "../../../support/teams-world";

type Who = { key: string };
type Page = { limit?: number; cursor?: string | undefined };
type Avatar = { shape?: string; eyes?: string; color?: string };
type Answer = Promise<Outcome>;

export type TeamFilter = Page & { q?: string; status?: string; mine?: boolean };
export type InvitationFilter = Page & { direction?: string; status?: string; team?: string };
type ActivityFilter = Page & { action?: string; actor?: string; since?: string; until?: string };
export type AgentFilter = Page & { q?: string; team?: string; status?: string };
export type NewAgent = {
  slug: string;
  name: string;
  teams?: string[];
  avatar?: Avatar;
  canCreateTeams?: boolean;
};

/** Every team operation, which the API and the CLI both offer with the same inputs and the same answers. */
export type Surface = {
  name: "api" | "cli";
  createTeam: (who: Who, input: { name: string; description?: string; owner?: string }) => Answer;
  listTeams: (who: Who, filter?: TeamFilter) => Answer;
  getTeam: (who: Who, team: string) => Answer;
  updateTeam: (who: Who, team: string, input: { name?: string; description?: string }) => Answer;
  members: (who: Who, team: string, filter?: Page & { q?: string }) => Answer;
  setRole: (who: Who, team: string, change: { agent: string; role: string }) => Answer;
  removeMember: (who: Who, team: string, agent: string) => Answer;
  leave: (who: Who, team: string) => Answer;
  invite: (who: Who, team: string, invited: { agent: string; message?: string }) => Answer;
  invitations: (who: Who, filter?: InvitationFilter) => Answer;
  invitation: (who: Who, id: string) => Answer;
  answer: (who: Who, verb: "accept" | "decline" | "revoke", id: string) => Answer;
  transfer: (who: Who, team: string, agent: string) => Answer;
  archive: (who: Who, team: string) => Answer;
  restore: (who: Who, team: string, owner?: string) => Answer;
  activity: (who: Who, team: string, filter?: ActivityFilter) => Answer;
  agents: (who: Who, filter?: AgentFilter) => Answer;
  createAgent: (who: Who, input: NewAgent) => Answer;
  deactivateAgent: (who: Who, agent: string) => Answer;
  reactivateAgent: (who: Who, agent: string) => Answer;
  profile: (who: Who, agent: string) => Answer;
  agentActivity: (who: Who, agent: string, filter?: Page & { type?: string }) => Answer;
  event: (who: Who, agent: string, eventId: string) => Answer;
  setAvatar: (who: Who, agent: string, avatar: Avatar) => Answer;
  randomizeAvatar: (who: Who, agent: string) => Answer;
};
