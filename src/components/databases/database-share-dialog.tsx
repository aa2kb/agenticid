import { useState } from "react";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { databaseApi, errorText, ROLE_LABELS } from "@/lib/databases/api";
import type { Candidates, Database, Grant, GrantRole, SubjectType } from "@/lib/databases/types";
import { DeleteDustbin01Icon as TrashIcon } from "@/components/icons";
import { Failure } from "./states";
import { useLoad } from "./use-load";

const ROLES = (["viewer", "commenter", "editor", "owner"] as const).map((value) => ({ value, label: ROLE_LABELS[value] }));
const TYPES: { value: SubjectType; label: string; hint: string }[] = [
  { value: "agent", label: "Agent", hint: "Agent: one active agent of this workspace." },
  { value: "team", label: "Team", hint: "All Agents: every active agent of this workspace (and a signed-in person acting as one). A team: the agents in it." },
  { value: "user", label: "Person", hint: "A person: that person in this console, whatever agent they act as. They must be a member of this workspace who has signed in to AgenticID." },
  { value: "workspace", label: "Whole workspace", hint: "Whole workspace: every agent and every member." },
];
/** The label on each row of the access list. */
const TYPE_LABEL: Record<SubjectType, string> = { agent: "Agent", team: "Team", user: "Person", workspace: "Workspace" };
const PLACEHOLDER: Record<SubjectType, string> = { agent: "Choose an agent", team: "Choose a team", user: "Choose a person", workspace: "" };

type Data = { grants: Grant[]; candidates: Candidates };
type Props = { agent: string; database: Database; open: boolean; onOpenChange: (open: boolean) => void; onChanged: () => void };

function RoleSelect({ value, onChange, label, disabled }: { value: GrantRole; onChange: (role: GrantRole) => void; label: string; disabled?: boolean }) {
  return (
    <Select items={ROLES} value={value} onValueChange={(next) => onChange(next as GrantRole)} disabled={disabled}>
      <SelectTrigger aria-label={label} size="sm" className="w-32">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {ROLES.map((role) => (
          <SelectItem key={role.value} value={role.value}>
            {role.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Loaded while the dialog is open, so the lists are never older than the last time it was opened. */
function Body({ agent, database, onChanged }: Omit<Props, "open" | "onOpenChange">) {
  const [data, reload] = useLoad<Data>(`${agent}:${database.id}`, async () => {
    const [grants, candidates] = await Promise.all([databaseApi.grants(agent, database.id), databaseApi.candidates(agent, database.id)]);
    return { grants, candidates };
  });
  const [type, setType] = useState<SubjectType>("agent");
  const [subject, setSubject] = useState("");
  const [role, setRole] = useState<GrantRole>("viewer");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      reload();
      onChanged();
    } catch (caught) {
      // The last owner and a team from another workspace are refused with their reason; it is shown as written.
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  if (data.status === "loading")
    return (
      <div className="grid gap-3" aria-busy="true" aria-label="Loading who has access">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  if (data.status === "error")
    return (
      <div className="grid gap-3">
        <Failure message={data.message} />
        <Button variant="outline" onClick={reload}>
          Try again
        </Button>
      </div>
    );

  const { grants, candidates } = data.data;
  const granted = new Set(grants.map((g) => `${g.subject.type}:${g.subject.id}`));
  const choices: Record<Exclude<SubjectType, "workspace">, { value: string; label: string }[]> = {
    agent: candidates.agents.map((a) => ({ value: a.id, label: a.name })),
    team: candidates.teams.map((t) => ({ value: t.id, label: t.label || t.name })),
    user: candidates.people.map((p) => ({ value: p.id, label: p.email ? `${p.name} (${p.email})` : p.name })),
  };
  const options = type === "workspace" ? [] : choices[type].filter((o) => !granted.has(`${type}:${o.value}`));
  const wholeWorkspace = type === "workspace";
  const target = wholeWorkspace ? candidates.workspace.id : subject;
  const taken = wholeWorkspace && granted.has(`workspace:${candidates.workspace.id}`);

  const give = () =>
    run(async () => {
      await databaseApi.grant(agent, database.id, type, target, role);
      setSubject("");
    });
  const change = (grant: Grant, next: GrantRole) => run(async () => void (await databaseApi.updateGrant(agent, database.id, grant.id, next)));
  const remove = (grant: Grant) => run(async () => void (await databaseApi.revoke(agent, database.id, grant.id)));

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Select
            items={TYPES}
            value={type}
            onValueChange={(next) => {
              setType(next as SubjectType);
              setSubject("");
            }}
          >
            <SelectTrigger aria-label="Who to give access to" className="w-44">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPES.map((t) => (
                <SelectItem key={t.value} value={t.value}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {wholeWorkspace ? (
            <span className="min-w-0 flex-1 truncate text-sm">{candidates.workspace.name || "This workspace"}</span>
          ) : (
            <Select items={options} value={subject} onValueChange={(next) => setSubject(next as string)}>
              <SelectTrigger aria-label={PLACEHOLDER[type]} className="min-w-0 flex-1">
                <SelectValue placeholder={PLACEHOLDER[type]} />
              </SelectTrigger>
              <SelectContent>
                {options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <RoleSelect value={role} onChange={setRole} label="Role for the new access" />
          <Button disabled={!target || busy || taken} onClick={() => void give()}>
            Grant access
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">{TYPES.find((t) => t.value === type)?.hint}</p>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-medium">Who has access</h3>
        <div className="grid gap-1">
          {grants.map((grant) => (
            <div key={grant.id} className="flex items-center justify-between gap-2 py-1">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate">{grant.subject.name}</span>
                {grant.subject.type === "user" && grant.subject.email && <span className="truncate text-muted-foreground">{grant.subject.email}</span>}
                <Badge variant="secondary" size="sm">
                  {TYPE_LABEL[grant.subject.type]}
                </Badge>
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <RoleSelect value={grant.role} onChange={(next) => void change(grant, next)} label={`Role of ${grant.subject.name}`} disabled={busy} />
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${grant.subject.name}`} disabled={busy} onClick={() => void remove(grant)}>
                  <TrashIcon className="size-4" />
                </Button>
              </span>
            </div>
          ))}
          {grants.length === 0 && <p className="text-sm text-muted-foreground">Nobody else has access yet.</p>}
        </div>
      </div>

      <Failure message={error} />
    </div>
  );
}

/** Who can use a database, and as what. Only an owner reaches it (the server checks again and says why it refuses). */
export function DatabaseShareDialog({ agent, database, open, onOpenChange, onChanged }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Share {database.name}</DialogTitle>
          <DialogDescription>Viewers read, commenters also comment, editors also change rows, owners also change tables, fields and sharing.</DialogDescription>
        </DialogHeader>
        {open && <Body agent={agent} database={database} onChanged={onChanged} />}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
