import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { errorText, isStale } from "@/lib/databases/api";
import { parseValue, TYPE_LABELS, type FieldDef } from "@/lib/databases/fields";
import type { FieldInput, FieldPatch, FieldUpdateResult } from "@/lib/databases/types";
import { blankField, buildField, draftOf, type FieldDraft, patchOf, settingsOf } from "./field-draft";
import { FieldFields } from "./field-fields";
import { Failure, StaleNotice } from "./states";
import { ValueInput, type InputContext } from "./value-input";
import { columnLabel, type DraftValue, toDraftValue, toValue } from "./values";

type DialogProps = { open: boolean; onOpenChange: (open: boolean) => void };
type TableRef = { key: string; label: string };

/** A form's submit with a busy flag; closes the dialog only when the action worked, otherwise shows why under the form. */
function useAction(onDone: () => void) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stale, setStale] = useState(false);
  const run = async (action: () => Promise<void>) => {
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
  return { pending, error, stale, setError, run };
}

// --- Add field (the pinned header) -----------------------------------------------------------------------------------

function AddForm({ tables, onAdd, onDone }: { tables: TableRef[]; onAdd: (input: FieldInput) => Promise<void>; onDone: () => void }) {
  const [draft, setDraft] = useState<FieldDraft>(blankField());
  const { pending, error, setError, run } = useAction(onDone);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const built = buildField(draft);
    if (!built.ok) return setError(built.message);
    void run(() => onAdd(built.input));
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Add field</DialogTitle>
        <DialogDescription>A new column for every row. Give the name and the type separately; the type becomes the end of the column key.</DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <FieldFields id="add-field" draft={draft} onChange={setDraft} tables={tables} error={error} />
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Adding…" : "Add field"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function AddFieldDialog({ open, onOpenChange, tables, onAdd }: DialogProps & { tables: TableRef[]; onAdd: (input: FieldInput) => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">{open && <AddForm tables={tables} onAdd={onAdd} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

// --- Edit field (rename, label, required, default, settings) ---------------------------------------------------------

function EditForm({
  field,
  tables,
  context,
  onSave,
  onLoadLatest,
  onDone,
}: {
  field: FieldDef;
  tables: TableRef[];
  context: InputContext;
  onSave: (patch: FieldPatch) => Promise<void>;
  onLoadLatest: () => Promise<void>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<FieldDraft>(() => draftOf(field));
  const [fallback, setFallback] = useState<DraftValue>(() => toDraftValue(field, field.default));
  const { pending, error, stale, setError, run } = useAction(onDone);
  const hasDefault = field.type !== "relation" && field.type !== "person";
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const made = patchOf(field, draft);
    if (!made.ok) return setError(made.message);
    const patch = made.patch;
    if (hasDefault && fallback !== toDraftValue(field, field.default)) {
      const value = toValue(field, fallback);
      const parsed = parseValue({ type: field.type, settings: field.settings, required: false }, value);
      if (!parsed.ok) return setError(`The default ${parsed.message}`);
      patch.default = value as FieldPatch["default"];
    }
    if (Object.keys(patch).length === 0) return onDone();
    void run(() => onSave(patch));
  };
  return (
    <>
      <DialogHeader>
        <DialogTitle>Edit {columnLabel(field)}</DialogTitle>
        <DialogDescription>
          The column key is <span className="font-mono">{field.key}</span>. Renaming changes the name part of the key everywhere it is used.
        </DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={submit} noValidate>
        <FieldFields id="edit-field" draft={draft} onChange={setDraft} tables={tables} withType={false} error={stale ? null : error} />
        {stale && error && <StaleNotice message={error} onLoad={onLoadLatest} />}
        {hasDefault && (
          <div className="grid gap-2">
            <Label htmlFor="edit-field-default">Default value (optional)</Label>
            <ValueInput id="edit-field-default" field={field} value={fallback} onChange={setFallback} context={context} />
            <p className="text-xs text-muted-foreground">New rows start with it. Making a field required needs one when rows are empty.</p>
          </div>
        )}
        <DialogFooter>
          <Button type="submit" disabled={pending} aria-busy={pending}>
            {pending ? "Saving…" : "Save field"}
          </Button>
        </DialogFooter>
      </form>
    </>
  );
}

export function EditFieldDialog({
  open,
  onOpenChange,
  field,
  tables,
  context,
  onSave,
  onLoadLatest,
}: DialogProps & { field: FieldDef; tables: TableRef[]; context: InputContext; onSave: (patch: FieldPatch) => Promise<void>; onLoadLatest: () => Promise<void> }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">{open && <EditForm field={field} tables={tables} context={context} onSave={onSave} onLoadLatest={onLoadLatest} onDone={() => onOpenChange(false)} />}</DialogContent>
    </Dialog>
  );
}

// --- Change type: preview the impact, then confirm -------------------------------------------------------------------

function TypeForm({
  field,
  tables,
  onPreview,
  onApply,
  onLoadLatest,
  onDone,
}: {
  field: FieldDef;
  tables: TableRef[];
  onPreview: (patch: FieldPatch) => Promise<FieldUpdateResult>;
  onApply: (patch: FieldPatch) => Promise<void>;
  onLoadLatest: () => Promise<void>;
  onDone: () => void;
}) {
  const [draft, setDraft] = useState<FieldDraft>(() => ({ ...draftOf(field), maxLength: "", min: "", max: "", options: "", table: "" }));
  const [result, setResult] = useState<FieldUpdateResult | null>(null);
  const [clearInvalid, setClearInvalid] = useState(false);
  const { pending, error, stale, setError, run } = useAction(onDone);

  const patch = (): FieldPatch | null => {
    if (draft.type === field.type) {
      setError("Choose a different type.");
      return null;
    }
    const settings = settingsOf(draft);
    if (!settings.ok) {
      setError(settings.message);
      return null;
    }
    return { type: draft.type, settings: settings.settings };
  };
  const preview = (event: FormEvent) => {
    event.preventDefault();
    const body = patch();
    if (!body) return;
    setError(null);
    void (async () => {
      try {
        // The preview changes nothing; it says how many rows convert, which cannot, and the new key.
        setResult(await onPreview({ ...body, preview: true }));
      } catch (caught) {
        setError(errorText(caught));
      }
    })();
  };
  const apply = () => {
    const body = patch();
    if (body) void run(() => onApply({ ...body, ...(clearInvalid ? { clearInvalid: true } : {}) }));
  };
  const blocked = result !== null && result.impact.invalid > 0 && !clearInvalid;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Change type of {columnLabel(field)}</DialogTitle>
        <DialogDescription>
          Now {TYPE_LABELS[field.type]}. The column key ends with its type, so it changes too. Nothing changes until you confirm.
        </DialogDescription>
      </DialogHeader>
      <form className="grid gap-4" onSubmit={preview} noValidate>
        <FieldFields
          id="type-field"
          draft={draft}
          onChange={(next) => {
            setDraft(next);
            setResult(null);
          }}
          tables={tables}
          withName={false}
        />
        {!result && (
          <Button type="submit" variant="outline">
            Preview the change
          </Button>
        )}
      </form>
      {result && (
        <div className="grid gap-3" aria-live="polite">
          <p className="text-sm">
            The column key becomes <span className="font-mono">{result.field.key}</span>.
          </p>
          <div className="grid gap-1 text-sm">
            <p>{result.impact.rows.toLocaleString("en-US")} rows have a value in this field.</p>
            <p>{result.impact.rewrites.toLocaleString("en-US")} values are rewritten to the new type.</p>
            <p>{result.impact.invalid.toLocaleString("en-US")} values cannot be converted.</p>
          </div>
          {result.impact.samples.length > 0 && (
            <div className="grid gap-1">
              <p className="text-sm font-medium">Examples that cannot be converted</p>
              {result.impact.samples.map((sample) => (
                <p key={sample.id} className="text-sm text-muted-foreground">
                  <span className="font-mono">{String(sample.value)}</span>: {sample.message}
                </p>
              ))}
            </div>
          )}
          {result.impact.invalid > 0 && (
            <div className="flex items-center gap-2">
              <Checkbox id="type-field-clear" checked={clearInvalid} onCheckedChange={(checked) => setClearInvalid(checked === true)} />
              <Label htmlFor="type-field-clear">Clear the values that cannot be converted</Label>
            </div>
          )}
          <Button disabled={pending || blocked} aria-busy={pending} onClick={apply}>
            {pending ? "Changing…" : "Change type"}
          </Button>
          {blocked && <p className="text-xs text-muted-foreground">Clear the values that cannot be converted to continue, or go back and choose another type.</p>}
        </div>
      )}
      {stale && error ? (
        <StaleNotice
          message={error}
          onLoad={async () => {
            await onLoadLatest();
            // The numbers above were counted on the old field: preview again, with the type already chosen.
            setResult(null);
          }}
        />
      ) : (
        <Failure message={error} />
      )}
    </>
  );
}

export function ChangeTypeDialog({
  open,
  onOpenChange,
  field,
  tables,
  onPreview,
  onApply,
  onLoadLatest,
}: DialogProps & {
  field: FieldDef;
  tables: TableRef[];
  onPreview: (patch: FieldPatch) => Promise<FieldUpdateResult>;
  onApply: (patch: FieldPatch) => Promise<void>;
  onLoadLatest: () => Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto">
        {open && <TypeForm field={field} tables={tables} onPreview={onPreview} onApply={onApply} onLoadLatest={onLoadLatest} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  );
}
