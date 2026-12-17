/** A field typed into a form, and how it becomes the API's field input (checked with the server's own rules first). */
import { checkBareName, cleanSettings, fullName, nameFromLabel, type FieldDef, type FieldType, type Settings } from "@/lib/databases/fields";
import type { FieldInput, FieldPatch } from "@/lib/databases/types";

export type FieldDraft = {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  maxLength: string;
  min: string;
  max: string;
  /** Single select: one option per line. */
  options: string;
  /** Relation: the key of the table it points at. */
  table: string;
};

export const blankField = (): FieldDraft => ({ name: "", label: "", type: "short_text", required: false, maxLength: "", min: "", max: "", options: "", table: "" });

export type Built = { ok: true; input: FieldInput; key: string } | { ok: false; message: string };

const whole = (text: string, what: string): number | { message: string } => {
  const n = Number(text.trim());
  return /^-?\d+$/.test(text.trim()) && Number.isSafeInteger(n) ? n : { message: `${what} must be a whole number` };
};

/** The settings a draft stands for, for its type only (a number box left behind by another type is ignored). */
export function settingsOf(draft: FieldDraft): { ok: true; settings: Settings } | { ok: false; message: string } {
  const raw: Record<string, unknown> = {};
  if (draft.type === "short_text" || draft.type === "long_text") {
    if (draft.maxLength.trim()) {
      const n = whole(draft.maxLength, "Maximum length");
      if (typeof n === "object") return { ok: false, message: n.message };
      raw.maxLength = n;
    }
  }
  if (draft.type === "integer") {
    for (const [key, text, what] of [["min", draft.min, "Minimum"], ["max", draft.max, "Maximum"]] as const) {
      if (!text.trim()) continue;
      const n = whole(text, what);
      if (typeof n === "object") return { ok: false, message: n.message };
      raw[key] = n;
    }
  }
  if (draft.type === "single_select") {
    const lines = draft.options.split("\n").map((line) => line.trim()).filter(Boolean);
    raw.options = lines.map((label) => ({ key: nameFromLabel(label).replaceAll("_", "-") || label.toLowerCase(), label }));
  }
  if (draft.type === "relation") raw.table = draft.table;
  const cleaned = cleanSettings(draft.type, raw);
  return cleaned.ok ? { ok: true, settings: cleaned.settings } : { ok: false, message: cleaned.message };
}

/** The API's field input for a draft, or the words that say what to fix. A name with `__` is refused as the server does. */
export function buildField(draft: FieldDraft): Built {
  const name = draft.name.trim() || nameFromLabel(draft.label.trim());
  const checked = checkBareName(name, "name");
  if (!checked.ok) return { ok: false, message: checked.message };
  const settings = settingsOf(draft);
  if (!settings.ok) return { ok: false, message: settings.message };
  const label = draft.label.trim();
  const input: FieldInput = { name: checked.name, type: draft.type, required: draft.required, ...(label ? { label } : {}), settings: settingsInput(draft) };
  return { ok: true, input, key: fullName(checked.name, draft.type) };
}

/** What is sent: only what the person typed, so the server fills in its own defaults. */
function settingsInput(draft: FieldDraft): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if ((draft.type === "short_text" || draft.type === "long_text") && draft.maxLength.trim()) out.maxLength = Number(draft.maxLength.trim());
  if (draft.type === "integer") {
    if (draft.min.trim()) out.min = Number(draft.min.trim());
    if (draft.max.trim()) out.max = Number(draft.max.trim());
  }
  if (draft.type === "single_select") {
    out.options = draft.options.split("\n").map((line) => line.trim()).filter(Boolean).map((label) => ({ key: nameFromLabel(label).replaceAll("_", "-") || label.toLowerCase(), label }));
  }
  if (draft.type === "relation") out.table = draft.table;
  return out;
}

/** The full key a draft will get, or null while the name is not usable yet. */
export function previewKey(draft: FieldDraft): string | null {
  const name = draft.name.trim() || nameFromLabel(draft.label.trim());
  const checked = checkBareName(name, "name");
  return checked.ok ? fullName(checked.name, draft.type) : null;
}

// --- Editing an existing field ---------------------------------------------------------------------------------------

/** The form's state for a field that exists. Select options show their labels, one per line. */
export function draftOf(field: FieldDef): FieldDraft {
  return {
    name: field.name,
    label: field.label,
    type: field.type,
    required: field.required,
    maxLength: field.settings.maxLength === undefined ? "" : String(field.settings.maxLength),
    min: field.type === "integer" && field.settings.min !== undefined ? String(field.settings.min) : "",
    max: field.type === "integer" && field.settings.max !== undefined ? String(field.settings.max) : "",
    options: (field.settings.options ?? []).map((o) => o.label).join("\n"),
    table: field.settings.table ?? "",
  };
}

/** Types whose settings the edit form offers (decimals and relations keep theirs as created). */
const EDITABLE_SETTINGS: ReadonlySet<FieldType> = new Set(["short_text", "long_text", "integer", "single_select"]);

/**
 * What changed between a field and its edit form, as the PATCH body: only the differences. A rename keeps the type,
 * so the full key changes only in its name part. Options keep the key of an option whose label stays.
 */
export function patchOf(field: FieldDef, draft: FieldDraft): { ok: true; patch: FieldPatch } | { ok: false; message: string } {
  const patch: FieldPatch = {};
  const name = draft.name.trim();
  if (name !== field.name) {
    const checked = checkBareName(name, "name");
    if (!checked.ok) return { ok: false, message: checked.message };
    patch.name = checked.name;
  }
  if (draft.label.trim() !== field.label) patch.label = draft.label.trim();
  if (draft.required !== field.required) patch.required = draft.required;
  if (EDITABLE_SETTINGS.has(field.type)) {
    const before = draftOf(field);
    if (draft.maxLength !== before.maxLength || draft.min !== before.min || draft.max !== before.max || draft.options !== before.options) {
      const settings = settingsOf({ ...draft, type: field.type });
      if (!settings.ok) return { ok: false, message: settings.message };
      const next: Record<string, unknown> = { ...settings.settings };
      if (field.type === "single_select") {
        const existing = field.settings.options ?? [];
        next.options = draft.options
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean)
          .map((label) => existing.find((o) => o.label === label) ?? { key: nameFromLabel(label).replaceAll("_", "-") || label.toLowerCase(), label });
      }
      patch.settings = next;
    }
  }
  return { ok: true, patch };
}
