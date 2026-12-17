import { useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/reui/badge";
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "@/components/reui/frame";
import { Button } from "@/components/ui/button";
import { teamsApi, type Team } from "@/lib/teams/api";
import { shortDate } from "@/lib/teams/view";
import type { AgentOption } from "./agent-picker";
import { ConfirmDialog, TeamFormDialog, TransferDialog } from "./team-dialogs";

type Props = { team: Team; agents: AgentOption[]; onChanged: (team?: Team) => void };

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <FramePanel className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <FrameTitle>{title}</FrameTitle>
        <FrameDescription>{description}</FrameDescription>
      </div>
      <div className="flex items-center gap-2">{children}</div>
    </FramePanel>
  );
}

/** Details, ownership and whether the team is active. A team the viewer cannot change shows why. */
export function TeamSettings({ team, agents, onChanged }: Props) {
  const [dialog, setDialog] = useState<"edit" | "transfer" | "archive" | "restore" | null>(null);
  const close = (open: boolean) => !open && setDialog(null);
  const fixed = team.automatic ? "All Agents is automatic: it follows the agents' status and cannot be changed." : null;

  return (
    <Frame className="w-full">
      <FrameHeader>
        <FrameTitle>
          <h2>Settings</h2>
        </FrameTitle>
        <FrameDescription>{fixed ?? `Created ${shortDate(team.createdAt)}${team.archivedAt ? `, archived ${shortDate(team.archivedAt)}` : ""}.`}</FrameDescription>
      </FrameHeader>
      <Section title="Team details" description={team.description || "No description yet."}>
        <Button variant="outline" disabled={!team.can.edit} onClick={() => setDialog("edit")}>
          Edit team
        </Button>
      </Section>
      <Section title="Ownership" description={team.owner ? `${team.owner.name} owns this team.` : "This team has no owner."}>
        {team.status === "archived" && <Badge variant="secondary">Archived</Badge>}
        <Button variant="outline" disabled={!team.can.transfer} onClick={() => setDialog("transfer")}>
          Transfer ownership
        </Button>
      </Section>
      <Section title="Team access" description={team.status === "archived" ? "Archived teams give no access. Restore it to bring access back." : "Archiving stops the access this team gives. Membership history stays."}>
        {team.status === "archived" ? (
          <Button variant="outline" disabled={!team.can.restore} onClick={() => setDialog("restore")}>
            Restore team
          </Button>
        ) : (
          <Button variant="destructive" disabled={!team.can.archive} onClick={() => setDialog("archive")}>
            Archive team
          </Button>
        )}
      </Section>
      {dialog === "edit" && <TeamFormDialog open onOpenChange={close} team={team} agents={agents} onDone={(saved) => { toast.success("Team saved"); onChanged(saved); }} />}
      {dialog === "transfer" && <TransferDialog open onOpenChange={close} team={team} agents={agents} onDone={(saved) => { toast.success("Ownership transferred"); onChanged(saved); }} />}
      {dialog === "archive" && (
        <ConfirmDialog
          open
          onOpenChange={close}
          title={`Archive ${team.name}?`}
          description="Access that comes from this team stops and open invitations are closed. You can restore it later."
          submitLabel="Archive team"
          destructive
          run={async () => {
            const { team: saved } = await teamsApi.archive(team.id);
            toast.success("Team archived");
            onChanged(saved);
          }}
        />
      )}
      {dialog === "restore" && (
        <ConfirmDialog
          open
          onOpenChange={close}
          title={`Restore ${team.name}?`}
          description="The team becomes active again with the members it had."
          submitLabel="Restore team"
          run={async () => {
            const { team: saved } = await teamsApi.restore(team.id);
            toast.success("Team restored");
            onChanged(saved);
          }}
        />
      )}
    </Frame>
  );
}
