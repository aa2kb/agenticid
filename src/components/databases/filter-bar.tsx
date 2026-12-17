import { useState } from "react";
import { FilterFunnelIcon } from "@/components/icons";
import { Badge } from "@/components/reui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { FieldDef } from "@/lib/databases/fields";
import { type Filter, needsValue, OPERATOR_LABELS, type Operator, operatorsFor } from "@/lib/databases/view";
import { MultipleCrossCancelIcon as CrossSquareIcon } from "@/components/icons";
import { PlusIcon } from "@/components/icons";
import type { Directory } from "./directory";
import { cellText, columnLabel, toLocalInput } from "./values";

type Props = { fields: FieldDef[]; filters: Filter[]; onChange: (filters: Filter[]) => void; directory: Directory };

const BOOLEANS = [
  { value: "true", label: "Yes" },
  { value: "false", label: "No" },
];

let counter = 0;
const nextId = () => `f${++counter}`;

/** One input for a filter's value, shaped by the field's type: the API takes ISO timestamps and "true"/"false". */
function ValueBox({ field, filter, onChange }: { field: FieldDef; filter: Filter; onChange: (value: string) => void }) {
  const label = `Value for ${columnLabel(field)}`;
  if (field.type === "checkbox")
    return (
      <Select items={BOOLEANS} value={filter.value} onValueChange={(value) => onChange((value as string) ?? "")}>
        <SelectTrigger aria-label={label} size="sm" className="w-28">
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {BOOLEANS.map((b) => (
            <SelectItem key={b.value} value={b.value}>
              {b.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  if (field.type === "single_select" && filter.op !== "in") {
    const items = (field.settings.options ?? []).map((o) => ({ value: o.key, label: o.label }));
    return (
      <Select items={items} value={filter.value} onValueChange={(value) => onChange((value as string) ?? "")}>
        <SelectTrigger aria-label={label} size="sm" className="w-36">
          <SelectValue placeholder="Choose" />
        </SelectTrigger>
        <SelectContent>
          {items.map((i) => (
            <SelectItem key={i.value} value={i.value}>
              {i.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    );
  }
  if (field.type === "timestamp" && filter.op !== "in")
    return (
      <Input
        aria-label={label}
        type="datetime-local"
        className="h-8 w-48"
        value={filter.value ? toLocalInput(filter.value) : ""}
        onChange={(event) => {
          const date = new Date(event.target.value);
          onChange(Number.isNaN(date.getTime()) ? "" : date.toISOString());
        }}
      />
    );
  if (field.type === "date" && filter.op !== "in") return <Input aria-label={label} type="date" className="h-8 w-40" value={filter.value} onChange={(event) => onChange(event.target.value)} />;
  return (
    <Input
      aria-label={label}
      className="h-8 w-40"
      value={filter.value}
      onChange={(event) => onChange(event.target.value)}
      inputMode={field.type === "integer" || field.type === "decimal" ? "decimal" : undefined}
      placeholder={filter.op === "in" ? "a, b, c" : "Value"}
      autoComplete="off"
    />
  );
}

/** What a filter says in words, for its chip. */
function describe(field: FieldDef | undefined, filter: Filter, directory: Directory): string {
  if (!field) return filter.key;
  const value = needsValue(filter.op) ? (field.type === "checkbox" ? (filter.value === "true" ? "Yes" : "No") : filter.op === "in" ? filter.value : cellText(field, filter.value, { labels: {}, directory })) : "";
  return `${columnLabel(field)} ${OPERATOR_LABELS[filter.op]}${value ? ` ${value}` : ""}`;
}

/** Filters as the API takes them: a field, an operator the field's type allows, and a value. Applied as they are completed. */
export function FilterBar({ fields, filters, onChange, directory }: Props) {
  const [open, setOpen] = useState(false);
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const set = (id: string, patch: Partial<Filter>) => onChange(filters.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const add = () => {
    const first = fields[0];
    if (first) onChange([...filters, { id: nextId(), key: first.key, op: operatorsFor(first.type)[0]!, value: "" }]);
  };
  const items = fields.map((f) => ({ value: f.key, label: columnLabel(f) }));
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger render={<Button variant="outline" size="sm" aria-label={filters.length ? `Filters, ${filters.length} active` : "Filters"} />}>
          <FilterFunnelIcon className="size-4" />
          Filters{filters.length > 0 && ` (${filters.length})`}
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto max-w-[calc(100vw-2rem)] gap-3">
          {filters.length === 0 && <p className="text-sm text-muted-foreground">Show only the rows that match. Add a filter to start.</p>}
          {filters.map((filter) => {
            const field = byKey.get(filter.key);
            const operators = field ? operatorsFor(field.type) : [];
            const opItems = operators.map((op) => ({ value: op, label: OPERATOR_LABELS[op] }));
            return (
              <div key={filter.id} className="flex flex-wrap items-center gap-1.5">
                <Select
                  items={items}
                  value={filter.key}
                  onValueChange={(key) => {
                    const next = byKey.get(key as string);
                    if (next) set(filter.id, { key: next.key, op: operatorsFor(next.type).includes(filter.op) ? filter.op : operatorsFor(next.type)[0]!, value: "" });
                  }}
                >
                  <SelectTrigger aria-label="Field to filter" size="sm" className="w-36">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {items.map((i) => (
                      <SelectItem key={i.value} value={i.value}>
                        {i.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select items={opItems} value={filter.op} onValueChange={(op) => set(filter.id, { op: op as Operator })}>
                  <SelectTrigger aria-label="Operator" size="sm" className="w-40">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {opItems.map((i) => (
                      <SelectItem key={i.value} value={i.value}>
                        {i.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {field && needsValue(filter.op) && <ValueBox field={field} filter={filter} onChange={(value) => set(filter.id, { value })} />}
                <Button variant="ghost" size="icon-sm" aria-label={`Remove filter on ${field ? columnLabel(field) : filter.key}`} onClick={() => onChange(filters.filter((f) => f.id !== filter.id))}>
                  <CrossSquareIcon className="size-4" />
                </Button>
              </div>
            );
          })}
          <div className="flex items-center justify-between gap-2">
            <Button variant="outline" size="sm" onClick={add} disabled={fields.length === 0}>
              <PlusIcon className="size-4" />
              Add filter
            </Button>
            {filters.length > 0 && (
              <Button variant="ghost" size="sm" onClick={() => onChange([])}>
                Clear all
              </Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
      {filters.map((filter) =>
        needsValue(filter.op) && !filter.value.trim() ? null : (
          <Badge key={filter.id} variant="outline" size="sm" className="gap-1">
            {describe(byKey.get(filter.key), filter, directory)}
            <Button variant="ghost" size="icon-xs" aria-label={`Remove filter ${describe(byKey.get(filter.key), filter, directory)}`} onClick={() => onChange(filters.filter((f) => f.id !== filter.id))}>
              <CrossSquareIcon className="size-3" />
            </Button>
          </Badge>
        ),
      )}
    </div>
  );
}
