import { type FormEvent, useState } from "react";
import { Failure } from "@/components/databases/states";
import { useLoad } from "@/components/drive/use-load";
import { CopyButton } from "@/components/console/copy-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { type ApiRepo, errorText, type GrantRole, repoApi, type SubjectType } from "@/lib/repos/api";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

const ROLES: { value: GrantRole; label: string }[] = [
  { value: "read", label: "Read" },
  { value: "write", label: "Write" },
];
const EXPIRIES = [
  { value: "3600", label: "1 hour" },
  { value: "86400", label: "24 hours" },
  { value: "604800", label: "7 days" },
  { value: "2592000", label: "30 days" },
  { value: "7776000", label: "90 days" },
];

/** A submit that shows the refusal under the form and keeps what was typed. */
function useSubmit() {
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
  const submit = (action: () => Promise<void>) => (event: FormEvent) => {
    event.preventDefault();
    void run(action);
  };
  return { busy, error, submit };
}

function Choice({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }) {
  return (
    <Field>
      <FieldLabel>{label}</FieldLabel>
      <Select items={options} value={value} onValueChange={(next) => onChange(next as string)}>
        <SelectTrigger aria-label={label} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

/** One value to copy: a remote, a command or a secret. */
function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <InputGroup>
      <InputGroupInput readOnly value={value} aria-label={label} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
      <InputGroupAddon align="inline-end">
        <CopyButton value={value} label={`Copy ${label}`} />
      </InputGroupAddon>
    </InputGroup>
  );
}

function NewRepoForm({ onCreated, onClose }: { onCreated: (repo: ApiRepo) => void; onClose: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const { busy, error, submit } = useSubmit();
  return (
    <form className="grid gap-4" onSubmit={submit(async () => onCreated(await repoApi.create({ name: name.trim(), ...(description.trim() ? { description: description.trim() } : {}) })))}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="repo-name">Name</FieldLabel>
          <Input id="repo-name" required autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
        </Field>
        <Field>
          <FieldLabel htmlFor="repo-description">Description</FieldLabel>
          <Textarea id="repo-description" maxLength={500} value={description} onChange={(e) => setDescription(e.target.value)} />
        </Field>
      </FieldGroup>
      <Failure message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button type="submit" disabled={busy || !name.trim()} aria-busy={busy}>
          {busy ? "Creating…" : "Create repository"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function NewRepoDialog({ open, onOpenChange, onCreated }: DialogProps & { onCreated: (repo: ApiRepo) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>New repository</DialogTitle>
          <DialogDescription>Your new repository starts private. Share it when you’re ready.</DialogDescription>
        </DialogHeader>
        <NewRepoForm onCreated={onCreated} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function ConnectDialog({ repo, open, onOpenChange, onViewAccess }: DialogProps & { repo: ApiRepo; onViewAccess: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Connect with Git</DialogTitle>
          <DialogDescription>Create your own repository token and configure Git to use it for HTTPS.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          <CopyField label="repository URL" value={repo.cloneUrl} />
          <CopyField label="clone command" value={`git clone ${repo.cloneUrl}`} />
          <p className="text-sm text-muted-foreground">When Git asks, the username is git and the password is your token.</p>
        </div>
        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              onOpenChange(false);
              onViewAccess();
            }}
          >
            View access
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ShareForm({ repo, onSaved, onClose }: { repo: ApiRepo; onSaved: () => void; onClose: () => void }) {
  const [data, reload] = useLoad(repo.id, (signal) => repoApi.candidates(repo.id, signal));
  const [subject, setSubject] = useState("");
  const [role, setRole] = useState<GrantRole>("read");
  const { busy, error, submit } = useSubmit();

  if (data.status === "loading")
    return (
      <div className="grid gap-3" aria-busy="true">
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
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

  const { agents, teams, people } = data.data;
  const groups = [
    { label: "People", options: people.map((p) => ({ value: `user:${p.id}`, label: `${p.name} (${p.email})` })) },
    { label: "Agents", options: agents.map((a) => ({ value: `agent:${a.id}`, label: a.name })) },
    { label: "Teams", options: teams.map((t) => ({ value: `team:${t.id}`, label: t.name })) },
  ].filter((group) => group.options.length > 0);
  const items = [{ value: "", label: "Choose who" }, ...groups.flatMap((g) => g.options)];

  return (
    <form
      className="grid gap-4"
      onSubmit={submit(async () => {
        const at = subject.indexOf(":");
        await repoApi.share(repo.id, { subjectType: subject.slice(0, at) as SubjectType, subjectId: subject.slice(at + 1), role });
        onSaved();
        onClose();
      })}
    >
      <FieldGroup>
        <Field>
          <FieldLabel>Share with</FieldLabel>
          <Select items={items} value={subject} onValueChange={(next) => setSubject(next as string)}>
            <SelectTrigger aria-label="Share with" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {groups.map((group) => (
                <SelectGroup key={group.label}>
                  <SelectLabel>{group.label}</SelectLabel>
                  {group.options.map((o) => (
                    <SelectItem key={o.value} value={o.value}>
                      {o.label}
                    </SelectItem>
                  ))}
                </SelectGroup>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Choice label="Share permission" value={role} options={ROLES} onChange={(next) => setRole(next as GrantRole)} />
      </FieldGroup>
      <Failure message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onClose}>
          Close
        </Button>
        <Button type="submit" disabled={busy || !subject} aria-busy={busy}>
          {busy ? "Saving…" : "Save access"}
        </Button>
      </DialogFooter>
    </form>
  );
}

export function ShareDialog({ repo, open, onOpenChange, onSaved }: DialogProps & { repo: ApiRepo; onSaved: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Share {repo.name}</DialogTitle>
          <DialogDescription>Give a workspace member, agent, or team access to this repository. They can then create their own token.</DialogDescription>
        </DialogHeader>
        <ShareForm repo={repo} onSaved={onSaved} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

/** Changing one grant between Read and Write. */
export function RoleDialog({ name, role: current, onSave, onClose }: { name: string; role: GrantRole; onSave: (role: GrantRole) => Promise<void>; onClose: () => void }) {
  const [role, setRole] = useState<GrantRole>(current);
  const { busy, error, submit } = useSubmit();
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Edit access for {name}</DialogTitle>
          <DialogDescription>Changing Write to Read stops pushes at once and revokes the write tokens that no longer fit.</DialogDescription>
        </DialogHeader>
        <form
          className="grid gap-4"
          onSubmit={submit(async () => {
            await onSave(role);
            onClose();
          })}
        >
          <Choice label="Share permission" value={role} options={ROLES} onChange={(next) => setRole(next as GrantRole)} />
          <Failure message={error} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Close
            </Button>
            <Button type="submit" disabled={busy} aria-busy={busy}>
              {busy ? "Saving…" : "Save access"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Creates a token and shows its secret once: it lives only in this dialog's state and is gone when it closes. */
function TokenForm({ repo, identity, onCreated, onClose }: { repo: ApiRepo; identity: string; onCreated: () => void; onClose: () => void }) {
  const [scope, setScope] = useState<GrantRole>("read");
  const [expiresIn, setExpiresIn] = useState("86400");
  const [secret, setSecret] = useState<string | null>(null);
  const { busy, error, submit } = useSubmit();

  if (secret)
    return (
      <>
        <DialogHeader>
          <DialogTitle>Copy your Git token</DialogTitle>
          <DialogDescription>Displayed once. Use it as the password when Git asks; the username is git.</DialogDescription>
        </DialogHeader>
        <CopyField label="Git token" value={secret} />
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </>
    );
  return (
    <>
      <DialogHeader>
        <DialogTitle>Create Git token</DialogTitle>
        <DialogDescription>
          {identity} · {repo.name}. Read allows clone, fetch and pull. Write also allows push.
        </DialogDescription>
      </DialogHeader>
      <form
        className="grid gap-4"
        onSubmit={submit(async () => {
          const made = await repoApi.createToken(repo.id, { scope, expiresIn: Number(expiresIn) });
          setSecret(made.secret);
          onCreated();
        })}
      >
        <FieldGroup>
          <Choice label="Token access" value={scope} options={repo.role === "read" ? ROLES.slice(0, 1) : ROLES} onChange={(next) => setScope(next as GrantRole)} />
          <Choice label="Expires in" value={expiresIn} options={EXPIRIES} onChange={setExpiresIn} />
        </FieldGroup>
        <Failure message={error} />
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
          <Button type="submit" disabled={busy} aria-busy={busy}>
            {busy ? "Creating…" : "Create token"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function TokenDialog({ repo, identity, open, onOpenChange, onCreated }: DialogProps & { repo: ApiRepo; identity: string; onCreated: () => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <TokenForm repo={repo} identity={identity} onCreated={onCreated} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}
