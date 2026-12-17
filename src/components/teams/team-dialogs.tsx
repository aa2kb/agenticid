import { useState } from "react";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { TEAM_DESCRIPTION_MAX, TEAM_NAME_MAX } from "@/lib/teams/rules";
import { teamsApi, type Team } from "@/lib/teams/api";
import { ActionDialog } from "./action-dialog";
import { AgentPicker, type AgentOption } from "./agent-picker";

type Shared = { open: boolean; onOpenChange: (open: boolean) => void };

/** New team (an owner is chosen: the person creating it is not an agent) or Edit team (name and description). */
export function TeamFormDialog({ open, onOpenChange, team, agents, onDone }: Shared & { team?: Team; agents: AgentOption[]; onDone: (team: Team) => void }) {
  const [name, setName] = useState(team?.name ?? "");
  const [description, setDescription] = useState(team?.description ?? "");
  const [owner, setOwner] = useState<string | null>(null);
  const editing = !!team;
  return (
    <ActionDialog
      key={open ? "open" : "closed"}
      open={open}
      onOpenChange={onOpenChange}
      title={editing ? "Edit team" : "New team"}
      description={editing ? "Change the team's name and description." : "A custom team is a group of agents who share access and work."}
      submitLabel={editing ? "Save team" : "Create team"}
      pendingLabel="Saving…"
      incomplete={!name.trim() || (!editing && !owner)}
      run={async () => {
        const { team: saved } = editing
          ? await teamsApi.update(team.id, { name: name.trim(), description })
          : await teamsApi.create({ name: name.trim(), description, ownerId: owner ?? undefined });
        onDone(saved);
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="team-name">Name</FieldLabel>
          <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={TEAM_NAME_MAX} autoComplete="off" required />
        </Field>
        <Field>
          <FieldLabel htmlFor="team-description">Description</FieldLabel>
          <Textarea id="team-description" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={TEAM_DESCRIPTION_MAX} rows={3} />
        </Field>
        {!editing && (
          <Field>
            <FieldLabel htmlFor="team-owner">Owner</FieldLabel>
            <AgentPicker id="team-owner" agents={agents} value={owner} onChange={setOwner} />
            <FieldDescription>The owner is an agent. It can manage the team and hand it over later.</FieldDescription>
          </Field>
        )}
      </FieldGroup>
    </ActionDialog>
  );
}

export function InviteDialog({ open, onOpenChange, team, agents, onDone }: Shared & { team: Team; agents: AgentOption[]; onDone: () => void }) {
  const [agent, setAgent] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  return (
    <ActionDialog
      key={open ? "open" : "closed"}
      open={open}
      onOpenChange={onOpenChange}
      title="Invite agent"
      description={`The agent joins ${team.name} as a Member once it accepts.`}
      submitLabel="Send invitation"
      pendingLabel="Sending…"
      incomplete={!agent}
      run={async () => {
        await teamsApi.invite(team.id, agent as string, message);
        onDone();
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="invite-agent">Agent</FieldLabel>
          <AgentPicker id="invite-agent" agents={agents} value={agent} onChange={setAgent} />
        </Field>
        <Field>
          <FieldLabel htmlFor="invite-message">Message (optional)</FieldLabel>
          <Textarea id="invite-message" value={message} onChange={(e) => setMessage(e.target.value)} rows={2} maxLength={500} />
        </Field>
      </FieldGroup>
    </ActionDialog>
  );
}

export function TransferDialog({ open, onOpenChange, team, agents, onDone }: Shared & { team: Team; agents: AgentOption[]; onDone: (team: Team) => void }) {
  const [agent, setAgent] = useState<string | null>(null);
  return (
    <ActionDialog
      key={open ? "open" : "closed"}
      open={open}
      onOpenChange={onOpenChange}
      title="Transfer ownership"
      description={`${team.owner?.name ?? "The current owner"} stays in ${team.name} as a Member. The new owner must be an active agent.`}
      submitLabel="Transfer ownership"
      pendingLabel="Transferring…"
      incomplete={!agent}
      run={async () => onDone((await teamsApi.transfer(team.id, agent as string)).team)}
    >
      <Field>
        <FieldLabel htmlFor="transfer-agent">New owner</FieldLabel>
        <AgentPicker id="transfer-agent" agents={agents} value={agent} onChange={setAgent} />
      </Field>
    </ActionDialog>
  );
}

/** A question with one answer: archive, restore, remove a member. */
export function ConfirmDialog({ open, onOpenChange, title, description, submitLabel, destructive, run }: Shared & { title: string; description: string; submitLabel: string; destructive?: boolean; run: () => Promise<unknown> }) {
  return <ActionDialog open={open} onOpenChange={onOpenChange} title={title} description={description} submitLabel={submitLabel} destructive={destructive} run={run} />;
}
