import { type FormEvent, useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { errorText, isStale } from "@/lib/databases/api";
import { checkBareName, FIELD_TYPES, LIMITS, nameFromLabel, TYPE_LABELS, type FieldType } from "@/lib/databases/fields";
import type { Database, FieldInput } from "@/lib/databases/types";
import { PlusIcon } from "@/components/icons";
import { DeleteDustbin01Icon as TrashIcon } from "@/components/icons";
import { Failure, StaleNotice } from "./states";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** Runs a submit with a busy flag and the refusal under the form; closes only when it worked. */
function useSubmit(action: () => Promise<void>, onDone: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    setStale(false);
    try {
      await action();
      onDone();
    } catch (caught) {
      setError(errorText(caught));
      setStale(isStale(caught));
      setPending(false);
    }
  };
  return { pending, error, stale, setError, submit };
}

// --- New database ----------------------------------------------------------------------------------------------------

function DatabaseForm({ onCreate, onDone }: { onCreate: (body: { name: string; description?: string; teamId?: string }) => Promise<void>; onDone: () => void }) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [teamId, setTeamId] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const { pending, error, submit } = useSubmit(async () => {
    const clean = name.trim();
    if (!clean) {
      setProblem("Give the database a name.");
      throw new Error("Give the database a name.");
    }
    setProblem(null);
    await onCreate({ name: clean, ...(description.trim() ? { description: description.trim() } : {}), ...(teamId.trim() ? { teamId: teamId.trim() } : {}) });
  }, onDone);
  return (
    <>
      <DialogHeader>
        <DialogTitle>New database</DialogTitle>
        <DialogDescription>A database holds tables of rows. It starts private to this agent; share it with other agents and teams afterwards.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="db-new-name">Name</Label>
          <Input id="db-new-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoFocus autoComplete="off" aria-invalid={error || problem ? true : undefined} aria-describedby="db-new-error" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="db-new-description">Description (optional)</Label>
          <Textarea id="db-new-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="db-new-team">Team (optional)</Label>
          <Input id="db-new-team" value={teamId} onChange={(event) => setTeamId(event.target.value)} autoComplete="off" placeholder="tm_…" />
          <p className="text-xs text-muted-foreground">The id of an agent team this agent belongs to. Its members get access.</p>
        </div>
        <Failure id="db-new-error" message={problem ?? error} />
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Creating…" : "Create database"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function NewDatabaseDialog({ open, onOpenChange, onCreate }: DialogProps & { onCreate: (body: { name: string; description?: string; teamId?: string }) => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open && <DatabaseForm onCreate={onCreate} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

// --- Rename ----------------------------------------------------------------------------------------------------------

function RenameForm({ database, onSave, onDone }: { database: Database; onSave: (body: { name: string; description: string }) => Promise<void>; onDone: () => void }) {
  const [name, setName] = useState(database.name);
  const [description, setDescription] = useState(database.description);
  const { pending, error, submit } = useSubmit(async () => {
    if (!name.trim()) throw new Error("Give the database a name.");
    await onSave({ name: name.trim(), description: description.trim() });
  }, onDone);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Rename database</DialogTitle>
        <DialogDescription>Only the name and description change. The tables and rows stay as they are.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="db-rename-name">Name</Label>
          <Input id="db-rename-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} autoFocus autoComplete="off" aria-describedby="db-rename-error" />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="db-rename-description">Description</Label>
          <Textarea id="db-rename-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} rows={3} />
        </div>
        <Failure id="db-rename-error" message={error} />
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function RenameDatabaseDialog({ database, open, onOpenChange, onSave }: DialogProps & { database: Database; onSave: (body: { name: string; description: string }) => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open && <RenameForm database={database} onSave={onSave} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

// --- Rename a table ---------------------------------------------------------------------------------------------------

function RenameTableForm({
  table,
  onSave,
  onLoadLatest,
  onDone,
}: {
  table: { key: string; label: string };
  onSave: (label: string) => Promise<void>;
  onLoadLatest: () => Promise<void>;
  onDone: () => void;
}) {
  const [label, setLabel] = useState(table.label);
  const { pending, error, stale, submit } = useSubmit(async () => {
    if (!label.trim()) throw new Error("Give the table a label.");
    await onSave(label.trim());
  }, onDone);
  return (
    <>
      <DialogHeader>
        <DialogTitle>Rename table</DialogTitle>
        <DialogDescription>Only the label changes. The key {table.key} stays the same in the API and the CLI, and the rows stay as they are.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="db-table-rename-label">Label</Label>
          <Input id="db-table-rename-label" value={label} onChange={(event) => setLabel(event.target.value)} maxLength={LIMITS.labelMax} autoFocus autoComplete="off" aria-describedby="db-table-rename-error" />
        </div>
        {stale && error ? <StaleNotice message={error} onLoad={onLoadLatest} /> : <Failure id="db-table-rename-error" message={error} />}
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function RenameTableDialog({
  table,
  open,
  onOpenChange,
  onSave,
  onLoadLatest,
}: DialogProps & { table: { key: string; label: string }; onSave: (label: string) => Promise<void>; onLoadLatest: () => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>{open && <RenameTableForm table={table} onSave={onSave} onLoadLatest={onLoadLatest} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

// --- Archive ---------------------------------------------------------------------------------------------------------

type ArchiveProps = DialogProps & { title: string; description: string; confirm: string; onConfirm: () => Promise<void> };

/** A confirmation for something that hides data from view (it can still be recovered from the API's archived lists). */
export function ArchiveDialog({ open, onOpenChange, title, description, confirm, onConfirm }: ArchiveProps) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setPending(true);
    setError(null);
    try {
      await onConfirm();
      onOpenChange(false);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setPending(false);
    }
  };
  return (
    <AlertDialog open={open} onOpenChange={(next) => !pending && onOpenChange(next)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <Failure message={error} />
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          {/* Not AlertDialogAction: it closes on click, and a refusal must stay visible. */}
          <Button variant="destructive" disabled={pending} aria-busy={pending} onClick={() => void run()}>
            {pending ? "Working…" : confirm}
          </Button>
        </AlertDialogFooter>
        <AlertDialogAction className="sr-only" tabIndex={-1} aria-hidden="true" />
      </AlertDialogContent>
    </AlertDialog>
  );
}

// --- New table -------------------------------------------------------------------------------------------------------

/** The types an initial field can have: the ones that need no further setting (select options and relations come later). */
const INITIAL_TYPES = FIELD_TYPES.filter((type) => type !== "single_select" && type !== "relation");
const INITIAL_ITEMS = INITIAL_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] }));

type InitialField = { id: number; name: string; type: FieldType };

function TableForm({ onCreate, onDone }: { onCreate: (body: { key: string; label?: string; fields?: FieldInput[] }) => Promise<void>; onDone: () => void }) {
  const [key, setKey] = useState("");
  const [label, setLabel] = useState("");
  const [fields, setFields] = useState<InitialField[]>([]);
  const [next, setNext] = useState(1);
  const [problem, setProblem] = useState<string | null>(null);
  const { pending, error, submit } = useSubmit(async () => {
    const tableKey = key.trim() || nameFromLabel(label.trim());
    const checked = checkBareName(tableKey, "table key");
    if (!checked.ok) {
      setProblem(checked.message);
      throw new Error(checked.message);
    }
    const inputs: FieldInput[] = [];
    for (const field of fields) {
      const name = field.name.trim();
      if (!name) continue;
      const bare = checkBareName(name, "name");
      if (!bare.ok) {
        setProblem(bare.message);
        throw new Error(bare.message);
      }
      inputs.push({ name: bare.name, type: field.type });
    }
    setProblem(null);
    await onCreate({ key: checked.name, ...(label.trim() ? { label: label.trim() } : {}), ...(inputs.length ? { fields: inputs } : {}) });
  }, onDone);
  const patch = (id: number, change: Partial<InitialField>) => setFields((list) => list.map((f) => (f.id === id ? { ...f, ...change } : f)));
  return (
    <>
      <DialogHeader>
        <DialogTitle>New table</DialogTitle>
        <DialogDescription>A table is a list of rows with the same fields. You can add and change fields afterwards.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <div className="grid gap-2">
          <Label htmlFor="db-table-key">Table key</Label>
          <Input id="db-table-key" value={key} onChange={(event) => setKey(event.target.value)} maxLength={LIMITS.nameMax * 2} autoFocus autoComplete="off" placeholder="orders" aria-describedby="db-table-error" />
          <p className="text-xs text-muted-foreground">Lower case letters, digits and single underscores. It is the table's name in the API and never changes.</p>
        </div>
        <div className="grid gap-2">
          <Label htmlFor="db-table-label">Label (optional)</Label>
          <Input id="db-table-label" value={label} onChange={(event) => setLabel(event.target.value)} maxLength={LIMITS.labelMax} autoComplete="off" placeholder="Orders" />
        </div>
        <div className="grid gap-2">
          <p className="text-sm font-medium">Fields (optional)</p>
          {fields.map((field, index) => (
            <div key={field.id} className="flex items-center gap-2">
              <Input aria-label={`Name of field ${index + 1}`} value={field.name} onChange={(event) => patch(field.id, { name: event.target.value })} autoComplete="off" placeholder="contact_email" className="min-w-0 flex-1" />
              <Select items={INITIAL_ITEMS} value={field.type} onValueChange={(value) => patch(field.id, { type: value as FieldType })}>
                <SelectTrigger aria-label={`Type of field ${index + 1}`} className="w-36">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {INITIAL_ITEMS.map((item) => (
                    <SelectItem key={item.value} value={item.value}>
                      {item.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove field ${index + 1}`} onClick={() => setFields((list) => list.filter((f) => f.id !== field.id))}>
                <TrashIcon className="size-4" />
              </Button>
            </div>
          ))}
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setFields((list) => [...list, { id: next, name: "", type: "short_text" }]);
                setNext(next + 1);
              }}
            >
              <PlusIcon className="size-4" />
              Add a field
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">Select and relation fields need options or a target table; add them from the table itself.</p>
        </div>
        <Failure id="db-table-error" message={problem ?? error} />
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Creating…" : "Create table"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function NewTableDialog({ open, onOpenChange, onCreate }: DialogProps & { onCreate: (body: { key: string; label?: string; fields?: FieldInput[] }) => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">{open && <TableForm onCreate={onCreate} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}
