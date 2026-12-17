import { useEffect, useMemo, useState } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { databaseApi } from "@/lib/databases/api";
import { LIMITS, type FieldDef } from "@/lib/databases/fields";
import type { Table } from "@/lib/databases/types";
import type { Directory } from "./directory";
import { TypeIcon } from "./type-icon";
import { activeFields, columnLabel, type DraftValue, rowTitle } from "./values";

export type InputContext = {
  agent: string;
  databaseId: string;
  tables: Table[];
  directory: Directory;
  /** Relation labels already known (the grid page): used to name the current choice before the choices load. */
  labels: Record<string, Record<string, string>>;
};

type Props = {
  id: string;
  field: FieldDef;
  value: DraftValue | undefined;
  onChange: (value: DraftValue) => void;
  context: InputContext;
  error?: string;
  disabled?: boolean;
};

/** A relation's choices: the first rows of the target table, named by its first text field. */
function RelationInput({ id, field, value, onChange, context, error, disabled }: Props) {
  const target = context.tables.find((t) => t.key === field.settings.table);
  const [items, setItems] = useState<{ value: string; label: string }[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => {
    if (!target) return;
    const controller = new AbortController();
    databaseApi.rows(context.agent, context.databaseId, target.key, { limit: LIMITS.pageMax }, controller.signal).then(
      (page) => !controller.signal.aborted && setItems(page.rows.map((row) => ({ value: row.id, label: rowTitle(activeFields(target.fields), row) }))),
      (caught: unknown) => !controller.signal.aborted && setFailed(caught instanceof Error ? caught.message : "Could not load the rows."),
    );
    return () => controller.abort();
  }, [context.agent, context.databaseId, target]);
  const current = typeof value === "string" ? value : "";
  const choices = useMemo(() => {
    const list = items ?? [];
    if (current && !list.some((item) => item.value === current)) return [{ value: current, label: context.labels[field.key]?.[current] ?? current }, ...list];
    return list;
  }, [items, current, context.labels, field.key]);
  const none = { value: "", label: "No choice" };
  return (
    <div className="grid gap-1">
      <Select items={[none, ...choices]} value={current} onValueChange={(next) => onChange((next as string) ?? "")} disabled={disabled || !target}>
        <SelectTrigger id={id} className="w-full" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
          <SelectValue placeholder={items === null && !failed ? "Loading rows…" : "Choose a row"} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="">No choice</SelectItem>
          {choices.map((choice) => (
            <SelectItem key={choice.value} value={choice.value}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {!target && <p className="text-xs text-muted-foreground">The table this field points at is gone.</p>}
      {failed && <p className="text-xs text-muted-foreground">{failed}</p>}
      {items && items.length >= LIMITS.pageMax && <p className="text-xs text-muted-foreground">Showing the first {LIMITS.pageMax} rows.</p>}
    </div>
  );
}

/** The input for one field's value, by type. Errors are tied to it with aria-describedby (the caller renders the text). */
export function ValueInput(props: Props) {
  const { id, field, value, onChange, context, error, disabled } = props;
  const text = typeof value === "string" ? value : "";
  const common = { id, disabled, "aria-invalid": error ? true : undefined, "aria-describedby": error ? `${id}-error` : undefined } as const;
  switch (field.type) {
    case "checkbox":
      return <Checkbox id={id} checked={value === true} onCheckedChange={(next) => onChange(next === true)} disabled={disabled} aria-describedby={error ? `${id}-error` : undefined} />;
    case "long_text":
      return <Textarea {...common} value={text} onChange={(event) => onChange(event.target.value)} rows={4} maxLength={field.settings.maxLength} />;
    case "single_select": {
      const items = [{ value: "", label: "No choice" }, ...(field.settings.options ?? []).map((o) => ({ value: o.key, label: o.label }))];
      return (
        <Select items={items} value={text} onValueChange={(next) => onChange((next as string) ?? "")} disabled={disabled}>
          <SelectTrigger id={id} className="w-full" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
            <SelectValue placeholder="Choose an option" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case "person": {
      if (context.directory.agents.length === 0) return <Input {...common} value={text} onChange={(event) => onChange(event.target.value)} placeholder="ag_…" autoComplete="off" />;
      const items = [{ value: "", label: "No choice" }, ...context.directory.agents.map((a) => ({ value: a.id, label: a.name }))];
      if (text && !items.some((i) => i.value === text)) items.push({ value: text, label: context.directory.nameOf(text) });
      return (
        <Select items={items} value={text} onValueChange={(next) => onChange((next as string) ?? "")} disabled={disabled}>
          <SelectTrigger id={id} className="w-full" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined}>
            <SelectValue placeholder="Choose an agent" />
          </SelectTrigger>
          <SelectContent>
            {items.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    case "relation":
      return <RelationInput {...props} />;
    case "integer":
      return <Input {...common} value={text} onChange={(event) => onChange(event.target.value)} inputMode="numeric" autoComplete="off" />;
    case "decimal":
      return <Input {...common} value={text} onChange={(event) => onChange(event.target.value)} inputMode="decimal" autoComplete="off" />;
    case "email":
      return <Input {...common} type="email" value={text} onChange={(event) => onChange(event.target.value)} autoComplete="off" />;
    case "phone":
      return <Input {...common} type="tel" value={text} onChange={(event) => onChange(event.target.value)} autoComplete="off" />;
    case "url":
      return <Input {...common} type="url" value={text} onChange={(event) => onChange(event.target.value)} placeholder="https://" autoComplete="off" />;
    case "date":
      return <Input {...common} type="date" value={text} onChange={(event) => onChange(event.target.value)} />;
    case "timestamp":
      return <Input {...common} type="datetime-local" value={text} onChange={(event) => onChange(event.target.value)} />;
    default:
      return <Input {...common} value={text} onChange={(event) => onChange(event.target.value)} maxLength={field.settings.maxLength} autoComplete="off" />;
  }
}

/** A labelled input with its error, the unit the add-row form and the record's edit form repeat for every field. */
export function FieldRow({ idPrefix, field, value, onChange, context, error, disabled }: Omit<Props, "id"> & { idPrefix: string }) {
  const id = `${idPrefix}-${field.key}`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id} className="gap-1.5">
        <TypeIcon type={field.type} className="size-3.5 text-muted-foreground" />
        {columnLabel(field)}
        {field.required && <span aria-hidden="true">*</span>}
      </Label>
      <ValueInput id={id} field={field} value={value} onChange={onChange} context={context} error={error} disabled={disabled} />
      {error && (
        <p id={`${id}-error`} role="alert" className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
