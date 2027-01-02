import { agents, agentTeamMembers, mailboxes } from "@schema";
import type { SQL, SQLWrapper } from "void/db";

import type { Avatar } from "@/lib/agent/avatar";
import { randomAvatar } from "@/lib/agent/random-avatar";
import { db } from "@/server/database";

import type { AgentInput } from "../api/schemas";
import { recordTeam } from "../teams/record-team";
import { auditEntry } from "./audit-entry";
import type { Author } from "./audit-entry";

type NewAgent = {
  id: string;
  input: AgentInput;
  mailbox: { id: string; address: SQL<string> };
  /** The custom teams it joins. */
  teamIds: string[];
};

/** The chosen look, with every part left open picked at random. */
function pickedAvatar(chosen: AgentInput["avatar"]): Avatar {
  const random = randomAvatar();
  return {
    shape: chosen?.shape ?? random.shape,
    eyes: chosen?.eyes ?? random.eyes,
    color: chosen?.color ?? random.color,
  };
}

function agentRow(workspaceId: string, { id, input }: NewAgent, createdAt: Date): SQLWrapper {
  const { slug, displayName, title, team, managerId, canCreateTeams } = input;
  const { shape, eyes, color } = pickedAvatar(input.avatar);
  return db.insert(agents).values({
    id,
    workspaceId,
    slug,
    displayName,
    title,
    team,
    managerId,
    canCreateTeams,
    avatarShape: shape,
    avatarEyes: eyes,
    avatarColor: color,
    createdAt,
  });
}

/** The statements that add an agent: its row, mailbox, team memberships and their history. */
export function newAgentRows(creator: Author, agent: NewAgent): SQLWrapper[] {
  const { workspaceId } = creator;
  const { id: agentId, mailbox, teamIds } = agent;
  const at = new Date();
  const joined = {
    action: "member_added",
    subjectAgentId: agentId,
    detail: { via: "agent_created" },
    at,
  };
  return [
    agentRow(workspaceId, agent, at),
    db.insert(mailboxes).values({ ...mailbox, workspaceId, agentId, createdAt: at }),
    auditEntry(creator, "agent.created", "agent", agentId, at),
    ...teamIds.flatMap((teamId) => [
      db
        .insert(agentTeamMembers)
        .values({ workspaceId, teamId, agentId, role: "member", createdAt: at }),
      ...recordTeam(creator, { ...joined, teamId }),
    ]),
  ];
}
