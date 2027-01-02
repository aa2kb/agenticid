import { notFound } from "../../api/not-found";
import { ApiProblemError } from "../../api/problem";
import { activeAgent } from "../active-agent";
import type { Caller } from "../caller";
import { memberRow } from "../member-row";
import { openCustomTeam } from "../open-custom-team";
import { requireActive } from "../require-active";
import { requireRole } from "../require-role";
import { describeInvitations } from "./describe-invitations";
import { getInvitation } from "./get-invitation";
import type { InvitationInfo, InvitationRow } from "./invitation-info";
import { pendingInvitation } from "./pending-invitation";
import { storeInvitation } from "./store-invitation";

type Invited = { invitation: InvitationInfo; created: boolean };

const MESSAGE_MAX = 280;

function requireMessage(message: string): void {
  if (message.length > MESSAGE_MAX || /\p{Cc}/u.test(message.replaceAll("\n", ""))) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      `message: At most ${MESSAGE_MAX} characters, no control characters`,
    );
  }
}

async function existing(caller: Caller, row: InvitationRow): Promise<Invited> {
  const [invitation] = await describeInvitations(caller, [row]);
  if (!invitation) throw notFound();
  return { invitation, created: false };
}

/** Invites an active agent as a Member. Asking again while one is pending returns that one (`created: false`). */
export async function inviteAgent(
  caller: Caller,
  teamId: string,
  { agentId, message }: { agentId: string; message: string },
): Promise<Invited> {
  const { team, standing } = await openCustomTeam(caller, teamId);
  requireRole(
    standing,
    ["owner", "manager"],
    "Only the owner, a manager or a workspace admin can invite",
  );
  requireActive(team);
  await activeAgent(caller.workspaceId, agentId);
  if (await memberRow(caller.workspaceId, teamId, agentId)) {
    throw new ApiProblemError(409, "already_member", "That agent is already a member of this team");
  }
  requireMessage(message);
  const pending = await pendingInvitation(teamId, agentId);
  if (pending && pending.expiresAt.getTime() > Date.now()) return existing(caller, pending);
  const invitation = { teamId, agentId, message, replaces: pending?.id };
  const stored = await storeInvitation(caller, invitation).catch(async (error: unknown) => {
    // The same invitation sent twice at the same moment: the unique pending index kept one.
    const raced = await pendingInvitation(teamId, agentId);
    if (raced) return raced;
    throw error;
  });
  if (typeof stored !== "string") return existing(caller, stored);
  return { invitation: await getInvitation(caller, stored), created: true };
}
