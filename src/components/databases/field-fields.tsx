import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { FIELD_TYPES, LIMITS, TYPE_LABELS, type FieldType } from "@/lib/databases/fields";
import { type FieldDraft, previewKey } from "./field-draft";

const TYPE_ITEMS = FIELD_TYPES.map((type) => ({ value: type, label: TYPE_LABELS[type] }));

type Props = {
  /** Distinguishes the inputs' ids when several forms are on the page. */
  id: string;
  draft: FieldDraft;
  onChange: (draft: FieldDraft) => void;
  /** The tables a relation can point at. */
  tables: { key: string; label: string }[];
  /** False when only the settings of an existing type are edited. */
  withType?: boolean;
  withName?: boolean;
  error?: string | null;
};

/** The shared inputs of a field: name, type (separate, never a typed suffix), label, required, and the settings of the type. */
export function FieldFields({ id, draft, onChange, tables, withType = true, withName = true, error }: Props) {
  const set = (patch: Partial<FieldDraft>) => onChange({ ...draft, ...patch });
  const key = previewKey(draft);
  const describedBy = error ? `${id}-error` : `${id}-key`;
  return (
    <div className="grid gap-4">
      {withName && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-name`}>Name</Label>
          <Input
            id={`${id}-name`}
            value={draft.name}
            onChange={(event) => set({ name: event.target.value })}
            maxLength={LIMITS.nameMax * 2}
            autoComplete="off"
            placeholder="contact_email"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
          />
          <p id={`${id}-key`} className="text-xs text-muted-foreground">
            {key ? (
              <>
                The column key will be <span className="font-mono text-foreground">{key}</span>. Lower case letters, digits and single underscores; the type is added for you.
              </>
            ) : (
              "Lower case letters, digits and single underscores, like contact_email. Give the type separately; it is added to the key for you."
            )}
          </p>
        </div>
      )}
      {withType && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-type`}>Type</Label>
          <Select items={TYPE_ITEMS} value={draft.type} onValueChange={(value) => set({ type: value as FieldType })}>
            <SelectTrigger id={`${id}-type`} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {TYPE_ITEMS.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor={`${id}-label`}>Label (optional)</Label>
        <Input id={`${id}-label`} value={draft.label} onChange={(event) => set({ label: event.target.value })} maxLength={LIMITS.labelMax} autoComplete="off" placeholder="Contact email" />
        <p className="text-xs text-muted-foreground">What the column header shows. Without one, it is made from the name.</p>
      </div>

      {(draft.type === "short_text" || draft.type === "long_text") && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-max-length`}>Maximum length (optional)</Label>
          <Input id={`${id}-max-length`} inputMode="numeric" value={draft.maxLength} onChange={(event) => set({ maxLength: event.target.value })} autoComplete="off" />
        </div>
      )}
      {draft.type === "integer" && (
        <div className="grid grid-cols-2 gap-3">
          <div className="grid gap-2">
            <Label htmlFor={`${id}-min`}>Minimum (optional)</Label>
            <Input id={`${id}-min`} inputMode="numeric" value={draft.min} onChange={(event) => set({ min: event.target.value })} autoComplete="off" />
          </div>
          <div className="grid gap-2">
            <Label htmlFor={`${id}-max`}>Maximum (optional)</Label>
            <Input id={`${id}-max`} inputMode="numeric" value={draft.max} onChange={(event) => set({ max: event.target.value })} autoComplete="off" />
          </div>
        </div>
      )}
      {draft.type === "single_select" && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-options`}>Options</Label>
          <Textarea id={`${id}-options`} value={draft.options} onChange={(event) => set({ options: event.target.value })} rows={4} placeholder={"Open\nIn progress\nDone"} />
          <p className="text-xs text-muted-foreground">One option per line.</p>
        </div>
      )}
      {draft.type === "relation" && (
        <div className="grid gap-2">
          <Label htmlFor={`${id}-table`}>Points at table</Label>
          <Select items={tables.map((t) => ({ value: t.key, label: t.label }))} value={draft.table} onValueChange={(value) => set({ table: value as string })}>
            <SelectTrigger id={`${id}-table`} className="w-full">
              <SelectValue placeholder={tables.length ? "Choose a table" : "No tables to point at yet"} />
            </SelectTrigger>
            <SelectContent>
              {tables.map((t) => (
                <SelectItem key={t.key} value={t.key}>
                  {t.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      <div className="flex items-center gap-2">
        <Checkbox id={`${id}-required`} checked={draft.required} onCheckedChange={(checked) => set({ required: checked === true })} />
        <Label htmlFor={`${id}-required`}>Required</Label>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
