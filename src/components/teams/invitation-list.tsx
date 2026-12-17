import { ItemPanel } from "@/components/console/item-panel";
import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item";
import { failureText, teamsApi, type Invitation } from "@/lib/teams/api";
import { shortDate } from "@/lib/teams/view";

const STATUS = {
  pending: { label: "Pending", variant: "warning-light" },
  accepted: { label: "Accepted", variant: "success-light" },
  declined: { label: "Declined", variant: "destructive-light" },
  revoked: { label: "Revoked", variant: "secondary" },
  invalidated: { label: "Closed", variant: "secondary" },
  expired: { label: "Expired", variant: "secondary" },
} as const;

type Answer = "accept" | "decline" | "revoke";
const DONE: Record<Answer, string> = { accept: "Invitation accepted", decline: "Invitation declined", revoke: "Invitation revoked" };

type Props = {
  invitations: Invitation[];
  /** Whose name leads: the invited agent (a team's own list) or the team (an agent's list). */
  lead: "invitee" | "team";
  /** Answer as this agent (a workspace admin acting for it). */
  agent?: string;
  onChanged: () => void;
};

/** Invitations with the answers the viewer may give: accept or decline when it is theirs, revoke when they lead the team. */
export function InvitationList({ invitations, lead, agent, onChanged }: Props) {
  const [busy, setBusy] = useState<string | null>(null);

  const answer = async (invitation: Invitation, action: Answer) => {
    setBusy(invitation.id);
    try {
      await teamsApi.answer(invitation.id, action, agent);
      toast.success(DONE[action]);
      onChanged();
    } catch (failure) {
      toast.error(failureText(failure));
      onChanged();
    } finally {
      setBusy(null);
    }
  };

  return (
    <ItemPanel>
      {invitations.map((invitation) => {
        const status = STATUS[invitation.status];
        return (
          <Item key={invitation.id} size="sm">
            <ItemContent>
              <ItemTitle>
                {lead === "invitee" ? invitation.invitee.name : invitation.team.name}
                <Badge variant={status.variant}>{status.label}</Badge>
              </ItemTitle>
              <ItemDescription>
                {lead === "invitee" ? "Invited" : `Invited to join as ${invitation.role}`} by {invitation.invitedBy.name} on {shortDate(invitation.createdAt)}
                {invitation.status === "pending" ? `, expires ${shortDate(invitation.expiresAt)}` : ""}
                {invitation.message ? `: “${invitation.message}”` : ""}
              </ItemDescription>
            </ItemContent>
            <ItemActions>
              {invitation.can.accept && (
                <Button size="sm" disabled={busy === invitation.id} onClick={() => void answer(invitation, "accept")}>
                  Accept
                </Button>
              )}
              {invitation.can.decline && (
                <Button size="sm" variant="outline" disabled={busy === invitation.id} onClick={() => void answer(invitation, "decline")}>
                  Decline
                </Button>
              )}
              {invitation.can.revoke && (
                <Button size="sm" variant="outline" disabled={busy === invitation.id} onClick={() => void answer(invitation, "revoke")}>
                  Revoke
                </Button>
              )}
            </ItemActions>
          </Item>
        );
      })}
    </ItemPanel>
  );
}
