import { useRouter } from "@void/react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { TeamOption } from "@/components/teams/team-picker";
import { teamsApi } from "@/lib/teams/api";
import { useNewAgent } from "@/hooks/use-new-agent";
import { agentRowId } from "@/lib/console/links";
import type { AgentCreation, AgentRef } from "@/lib/console/types";
import { UserPlusIcon as AddUserIcon } from "@/components/icons";
import { NewAgentForm } from "./new-agent-form";

const ADMINS_ONLY = "Only team admins can add agents.";

const Label = ({ text }: { text: string }) => (
  <>
    <AddUserIcon />
    {text}
  </>
);

/** A disabled button takes no pointer or focus, so a wrapper carries the reason. */
function NotAllowed({ label }: { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger render={<span tabIndex={0} className="inline-flex" />}>
        <Button disabled>
          <Label text={label} />
        </Button>
        <span className="sr-only">{ADMINS_ONLY}</span>
      </TooltipTrigger>
      <TooltipContent>{ADMINS_ONLY}</TooltipContent>
    </Tooltip>
  );
}

/** What happens once the agent exists. By default the list is read again and the keyboard goes to the new row. */
type AfterAdd = { onAdded?: () => void; afterAdd?: (agent: AgentRef) => Promise<unknown>; /** The team the agent is created from: it is selected and stays selected. */ teamId?: string | null };

function NewAgentDialog({ suffix, label, onAdded, afterAdd, teamId = null }: { suffix: string; label: string } & AfterAdd) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const added = useRef<string | null>(null);

  const finish = async (agent: AgentRef) => {
    onAdded?.();
    // The agent exists whether or not the next screen can be read.
    await (afterAdd ? afterAdd(agent) : router.refresh()).catch(() => undefined);
    added.current = agent.slug;
    setOpen(false);
    toast.success(`${agent.name} added`);
  };
  const form = useNewAgent(finish, teamId);
  const [teams, setTeams] = useState<TeamOption[]>([]);
  // The teams are read when the dialog opens, so a team made a moment ago is there.
  useEffect(() => {
    if (!open) return;
    const stop = new AbortController();
    teamsApi
      .teams({ status: "active" }, stop.signal)
      .then(({ teams: all }) => setTeams(all.filter((t) => t.kind === "custom").map((t) => ({ id: t.id, name: t.name }))))
      .catch(() => undefined);
    return () => stop.abort();
  }, [open]);

  const change = (next: boolean) => {
    if (!next && form.running.current) return;
    if (next) {
      form.reset();
      added.current = null;
    }
    setOpen(next);
  };
  /** The new row after adding; otherwise the dialog's own choice, the button that opened it. */
  const finalFocus = () => (added.current ? (document.getElementById(agentRowId(added.current)) ?? true) : true);

  return (
    <Dialog open={open} onOpenChange={change}>
      <DialogTrigger render={<Button />}>
        <Label text={label} />
      </DialogTrigger>
      <DialogContent finalFocus={finalFocus}>
        <DialogHeader>
          <DialogTitle>New agent</DialogTitle>
        </DialogHeader>
        <NewAgentForm form={form} suffix={suffix} teams={teams} lockedTeam={teamId} />
      </DialogContent>
    </Dialog>
  );
}

type Props = { creation: AgentCreation; label?: string } & AfterAdd;

/** "New agent": a form for admins, and the reason for everyone else. */
export function NewAgent({ creation, label = "New agent", ...after }: Props) {
  return creation.allowed ? <NewAgentDialog suffix={creation.suffix} label={label} {...after} /> : <NotAllowed label={label} />;
}
