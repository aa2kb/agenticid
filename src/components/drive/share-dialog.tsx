import { useState } from "react";
import { Badge } from "@/components/reui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { driveApi, errorText } from "@/lib/drive/api";
import type { Candidates, Drive, Grant, GrantRole, Grants } from "@/lib/drive/types";
import { DeleteDustbin01Icon as TrashIcon } from "@/components/icons";
import { useLoad } from "./use-load";

const ROLES = [
  { value: "viewer", label: "Viewer" },
  { value: "editor", label: "Editor" },
];
const TYPES = [
  { value: "agent", label: "Agent" },
  { value: "team", label: "Team" },
];

type Data = { grants: Grants; candidates: Candidates };
type Props = { agent: string; drive: Drive; open: boolean; onOpenChange: (open: boolean) => void; onChanged: () => void };

function Failure({ message }: { message: string | null }) {
  return message ? (
    <p role="alert" className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function RoleSelect({ value, onChange, label, disabled }: { value: GrantRole; onChange: (role: GrantRole) => void; label: string; disabled?: boolean }) {
  return (
    <Select items={ROLES} value={value} onValueChange={(next) => onChange(next as GrantRole)} disabled={disabled}>
      <SelectTrigger aria-label={label} size="sm" className="w-28">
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
function Body({ agent, drive, onChanged, onClose }: Omit<Props, "open" | "onOpenChange"> & { onClose: () => void }) {
  const [data, reload] = useLoad<Data>(`${agent}:${drive.id}`, async () => {
    const [grants, candidates] = await Promise.all([driveApi.grants(agent, drive.id), driveApi.candidates(agent, drive.id)]);
    return { grants, candidates };
  });
  const [type, setType] = useState<"agent" | "team">("agent");
  const [subject, setSubject] = useState("");
  const [role, setRole] = useState<GrantRole>("viewer");
  const [heir, setHeir] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  };

  if (data.status === "loading")
    return (
      <div className="grid gap-3" aria-busy="true">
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
  const hasTeams = candidates.teams.length > 0;
  const granted = new Set(grants.grants.map((g) => g.subject.id));
  const options = (type === "team" ? candidates.teams.map((t) => ({ value: t.id, label: t.label ?? t.name })) : candidates.agents.map((a) => ({ value: a.id, label: a.name }))).filter(
    (o) => !granted.has(o.value),
  );
  const heirOptions = candidates.agents.map((a) => ({ value: a.id, label: a.name }));
  const heirName = heirOptions.find((o) => o.value === heir)?.label ?? "";

  const give = () =>
    run(async () => {
      await driveApi.grant(agent, drive.id, type, subject, role);
      setSubject("");
      reload();
    });
  const change = (grant: Grant, next: GrantRole) =>
    run(async () => {
      await driveApi.grant(agent, drive.id, grant.subject.type, grant.subject.id, next);
      reload();
    });
  const remove = (grant: Grant) =>
    run(async () => {
      await driveApi.revoke(agent, drive.id, grant.id);
      reload();
    });
  const transfer = () =>
    run(async () => {
      await driveApi.transfer(agent, drive.id, heir);
      setConfirming(false);
      onChanged();
      onClose();
    });

  return (
    <div className="grid gap-5">
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {hasTeams && (
            <Select
              items={TYPES}
              value={type}
              onValueChange={(next) => {
                setType(next as "agent" | "team");
                setSubject("");
              }}
            >
              <SelectTrigger aria-label="Agent or team" className="w-24">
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
          )}
          <Select items={options} value={subject} onValueChange={(next) => setSubject(next as string)}>
            <SelectTrigger aria-label={type === "team" ? "Choose a team" : "Choose an agent"} className="min-w-0 flex-1">
              <SelectValue placeholder={type === "team" ? "Choose a team" : "Choose an agent"} />
            </SelectTrigger>
            <SelectContent>
              {options.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <RoleSelect value={role} onChange={setRole} label="Role for the new access" />
          <Button disabled={!subject || busy} onClick={() => void give()}>
            Grant access
          </Button>
        </div>
      </div>

      <div className="grid gap-2">
        <h3 className="text-sm font-medium">Agents and teams with access</h3>
        <div className="grid gap-1">
          <div className="flex items-center justify-between gap-2 py-1">
            <span className="min-w-0 truncate text-sm">{grants.owner.name}</span>
            <Badge variant="primary-light" size="sm">
              Owner
            </Badge>
          </div>
          {grants.grants.map((grant) => (
            <div key={grant.id} className="flex items-center justify-between gap-2 py-1">
              <span className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate">{grant.subject.name}</span>
                {grant.subject.type === "team" && (
                  <Badge variant="secondary" size="sm">
                    Team
                  </Badge>
                )}
              </span>
              <span className="flex shrink-0 items-center gap-1">
                <RoleSelect value={grant.role} onChange={(next) => void change(grant, next)} label={`Role of ${grant.subject.name}`} disabled={busy} />
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${grant.subject.name}`} disabled={busy} onClick={() => void remove(grant)}>
                  <TrashIcon className="size-4" />
                </Button>
              </span>
            </div>
          ))}
          {grants.grants.length === 0 && <p className="text-sm text-muted-foreground">Only the owner has access so far.</p>}
        </div>
      </div>

      <Separator />

      <div className="grid gap-2">
        <h3 className="text-sm font-medium">Transfer ownership</h3>
        <div className="flex flex-wrap items-center gap-2">
          <Select items={heirOptions} value={heir} onValueChange={(next) => setHeir(next as string)}>
            <SelectTrigger aria-label="New owner" className="min-w-0 flex-1">
              <SelectValue placeholder="Select an agent" />
            </SelectTrigger>
            <SelectContent>
              {heirOptions.map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="outline" disabled={!heir || busy} onClick={() => setConfirming(true)}>
            Transfer ownership
          </Button>
        </div>
      </div>

      <Failure message={error} />

      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Transfer {drive.name} to {heirName}?</AlertDialogTitle>
            <AlertDialogDescription>
              The new owner will manage access and future transfers. {grants.owner.name} will keep Editor access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel transfer</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => void transfer()}>
              Confirm transfer
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Who can use a Shared Drive, and who owns it. Only the owner reaches it (the server checks again). */
export function ShareDialog({ agent, drive, open, onOpenChange, onChanged }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Share {drive.name}</DialogTitle>
          <DialogDescription>Give an agent or a team access to every file in this drive.</DialogDescription>
        </DialogHeader>
        {open && <Body agent={agent} drive={drive} onChanged={onChanged} onClose={() => onOpenChange(false)} />}
        <DialogFooter>
          <Button onClick={() => onOpenChange(false)}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
