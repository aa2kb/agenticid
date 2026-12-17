import { type FormEvent, useState } from "react";
import { Link } from "@void/react";
import type { ScreenHref } from "@/lib/console/links";
import { CopyLinkButton } from "@/components/items/copy-link-button";
import { ItemComments } from "@/components/items/item-comments";
import { Button, buttonVariants } from "@/components/ui/button";
import { itemPageHref } from "@/lib/items/api";
import { itemRef, itemUrl, refString } from "@/lib/items/refs";
import { ArrowRightIcon as MaximizeIcon } from "@/components/icons";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Separator } from "@/components/ui/separator";
import { atLeast, databaseApi, errorCode, errorText, isStale } from "@/lib/databases/api";
import type { FieldDef } from "@/lib/databases/fields";
import type { Database, Row, Table } from "@/lib/databases/types";
import { toast } from "sonner";
import { ArchiveDialog } from "./database-dialogs";
import type { Directory } from "./directory";
import { type ConflictLine, conflictLines } from "./row-conflict";
import { RowConflictAlert } from "./row-conflict-alert";
import { RowTimeline } from "./row-timeline";
import { Failure, Loading, Problem } from "./states";
import { useLoad } from "./use-load";
import { FieldRow, type InputContext } from "./value-input";
import { activeFields, cellText, changedKeys, checkDraft, type Draft, draftFor, errorForField, formatWhen, rowTitle } from "./values";

// --- Add row ---------------------------------------------------------------------------------------------------------

function AddRowForm({ fields, context, onAdd, onDone }: { fields: FieldDef[]; context: InputContext; onAdd: (data: Record<string, unknown>) => Promise<void>; onDone: () => void }) {
  const [draft, setDraft] = useState<Draft>(() => draftFor(fields));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const checked = checkDraft(fields, draft);
    setErrors(checked.errors);
    setFailure(null);
    if (Object.keys(checked.errors).length) return;
    setPending(true);
    try {
      await onAdd(checked.data);
      onDone();
    } catch (caught) {
      const message = errorText(caught);
      const onField = errorForField(fields, message);
      if (onField) setErrors({ [onField.key]: onField.message });
      else setFailure(message);
      setPending(false);
    }
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add row</DialogTitle>
        <DialogDescription>Fields left empty get their default, or stay empty. Fields marked * are required.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={(event) => void submit(event)} noValidate>
        {fields.map((field) => (
          <FieldRow key={field.key} idPrefix="add-row" field={field} value={draft[field.key]} onChange={(value) => setDraft((d) => ({ ...d, [field.key]: value }))} context={context} error={errors[field.key]} />
        ))}
        {fields.length === 0 && <p className="text-sm text-muted-foreground">This table has no fields yet. Add a field first.</p>}
        <Failure message={failure} />
        <DialogFooter>
          <Button type="submit" disabled={pending || fields.length === 0} aria-busy={pending}>
            {pending ? "Adding…" : "Add row"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function AddRowDialog({
  open,
  onOpenChange,
  fields,
  context,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  fields: FieldDef[];
  context: InputContext;
  onAdd: (data: Record<string, unknown>) => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">{open && <AddRowForm fields={fields} context={context} onAdd={onAdd} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

// --- The record ------------------------------------------------------------------------------------------------------

type RecordProps = {
  agent: string;
  database: Database;
  table: Table;
  fields: FieldDef[];
  row: Row;
  context: InputContext;
  directory: Directory;
  onSaved: (row: Row) => void;
  onArchived: () => void;
  /** The server says the table's fields changed under us. */
  onSchemaStale: () => void;
  /** Fetch the record again (after a version conflict). */
  onReload: () => void;
};

function RecordForm({ agent, database, table, fields, row, context, directory, onSaved, onArchived, onSchemaStale, onReload }: RecordProps) {
  const editable = atLeast(database.role, "editor");
  const [draft, setDraft] = useState<Draft>(() => draftFor(fields, row));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [failure, setFailure] = useState<string | null>(null);
  /** Set when a save was refused because the record changed: the latest version and what differs from the draft. */
  const [conflict, setConflict] = useState<{ version: number; lines: ConflictLine[] | null } | null>(null);
  const [pending, setPending] = useState(false);
  const [archiving, setArchiving] = useState(false);
  const dirty = changedKeys(fields, row, draft).size > 0;

  /** Sends the changed fields on `version`: the one read with the form, or (after an explicit choice) the latest. */
  const submit = async (version: number) => {
    const changed = changedKeys(fields, row, draft);
    if (changed.size === 0) return;
    const checked = checkDraft(fields, draft, changed);
    setErrors(checked.errors);
    setFailure(null);
    if (Object.keys(checked.errors).length) return;
    setPending(true);
    try {
      const saved = await databaseApi.updateRow(agent, database.id, table.key, row.id, checked.data, version);
      toast.success("Record saved");
      onSaved(saved);
    } catch (caught) {
      if (isStale(caught)) await showConflict(changed);
      else if (errorCode(caught) === "schema_changed") onSchemaStale();
      else {
        const message = errorText(caught);
        const onField = errorForField(fields, message);
        if (onField) setErrors({ [onField.key]: onField.message });
        else setFailure(message);
      }
    } finally {
      setPending(false);
    }
  };

  /** Reads the latest record and keeps the draft: the form is not touched, only the notice appears. */
  const showConflict = async (changed: ReadonlySet<string>) => {
    try {
      const { row: latest } = await databaseApi.row(agent, database.id, table.key, row.id);
      setConflict({ version: latest.version, lines: conflictLines(fields, changed, draft, row, latest, { labels: context.labels, directory }) });
    } catch (caught) {
      setConflict({ version: row.version, lines: null });
      setFailure(errorText(caught));
    }
  };

  const save = (event: FormEvent) => {
    event.preventDefault();
    return submit(row.version);
  };

  return (
    <div className="grid gap-4">
      {conflict && <RowConflictAlert lines={conflict.lines} pending={pending} onKeep={() => void submit(conflict.version)} onReload={onReload} />}
      {editable ? (
        <form className="grid gap-4" onSubmit={(event) => void save(event)} noValidate>
          {fields.map((field) => (
            <FieldRow key={field.key} idPrefix="record" field={field} value={draft[field.key]} onChange={(value) => setDraft((d) => ({ ...d, [field.key]: value }))} context={context} error={errors[field.key]} disabled={pending} />
          ))}
          <Failure message={failure} />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={!dirty || pending} aria-busy={pending}>
              {pending ? "Saving…" : "Save changes"}
            </Button>
            <Button type="button" variant="ghost" disabled={!dirty || pending} onClick={() => {
                setDraft(draftFor(fields, row));
                setConflict(null);
              }}>
              Discard changes
            </Button>
            <Button type="button" variant="outline" className="ml-auto" onClick={() => setArchiving(true)}>
              Archive record
            </Button>
          </div>
        </form>
      ) : (
        <div className="grid gap-3">
          {fields.map((field) => {
            const text = cellText(field, row.data[field.key] ?? null, { labels: context.labels, directory });
            return (
              <div key={field.key} className="grid gap-0.5">
                <p className="text-xs text-muted-foreground">{field.label}</p>
                <p className="text-sm whitespace-pre-wrap">{text || "-"}</p>
              </div>
            );
          })}
          <p className="text-xs text-muted-foreground">You can read this record{atLeast(database.role, "commenter") ? " and comment on it" : ""}. Editors change values.</p>
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Created {formatWhen(row.createdAt)} by {directory.nameOf(row.createdBy)}. Last changed {formatWhen(row.updatedAt)} by {directory.nameOf(row.updatedBy)}.
      </p>
      <ArchiveDialog
        open={archiving}
        onOpenChange={setArchiving}
        title="Archive this record?"
        description="It disappears from the table and from search. Its comments and activity are kept."
        confirm="Archive record"
        onConfirm={async () => {
          await databaseApi.archiveRow(agent, database.id, table.key, row.id);
          toast.success("Record archived");
          onArchived();
        }}
      />
    </div>
  );
}

type SheetProps = Omit<RecordProps, "row" | "fields" | "onReload" | "onSaved"> & {
  /** The console the screen is in: with it the sheet offers the record's full page and shows its discussion (the same one as on that page). */
  base?: "/app" | "/demo" | "/preview/agentframe-app";
  rowId: string | null; onClose: () => void; onSaved: (row: Row) => void };

/** The right-hand detail of one row: its fields (editable by editors) and, below, the shared timeline. */
export function RowSheet({ rowId, onClose, onSaved, base, ...props }: SheetProps) {
  const { agent, database, table, directory } = props;
  const fields = activeFields(table.fields);
  const [loaded, reload] = useLoad<Row>(rowId ? `${agent}:${database.id}:${table.key}:${rowId}` : null, (signal) => databaseApi.row(agent, database.id, table.key, rowId!, signal).then((r) => r.row));
  const row = loaded.status === "ready" ? loaded.data : null;
  const ref = rowId ? refString(itemRef("row", database.id, table.key, rowId)) : "";
  return (
    <Sheet open={rowId !== null} onOpenChange={(open) => !open && onClose()}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
        <SheetHeader>
          <SheetTitle>{row ? rowTitle(fields, row) : "Record"}</SheetTitle>
          <SheetDescription>
            {table.label} / Record
          </SheetDescription>
        </SheetHeader>
        <div className="grid gap-5 px-4 pb-6">
          {base && rowId && (
            <div className="flex flex-wrap items-center gap-2">
              <Link href={itemPageHref(base, ref) as ScreenHref} className={buttonVariants({ variant: "outline", size: "sm" })}>
                <MaximizeIcon /> Open full page
              </Link>
              <CopyLinkButton url={itemUrl(ref)} />
            </div>
          )}
          {loaded.status === "loading" && <Loading label="Loading the record" />}
          {loaded.status === "error" && <Problem title="This record could not be opened" message={loaded.message} retry={reload} />}
          {row && rowId && (
            <>
              <RecordForm
                key={`${row.id}:${row.version}`}
                {...props}
                fields={fields}
                row={row}
                onReload={reload}
                onSaved={(saved) => {
                  onSaved(saved);
                  reload();
                }}
              />
              <Separator />
              {base && (
                <>
                  <ItemComments itemRef={ref} agent={agent} canComment={atLeast(database.role, "commenter")} />
                  <Separator />
                </>
              )}
              <RowTimeline key={row.version} agent={agent} databaseId={database.id} table={table.key} rowId={row.id} role={database.role} fields={fields} directory={directory} activityOnly={Boolean(base)} />
            </>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
