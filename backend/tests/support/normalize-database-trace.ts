import { z } from "@hono/zod-openapi";

import type { DatabaseOutcome as Outcome } from "./databases-surfaces";

function entryKey(input: unknown): string {
  const entry = z
    .object({
      kind: z.string(),
      action: z.string().optional(),
      actor: z.string().optional(),
      author: z.string().optional(),
      body: z.string().optional(),
      changes: z.array(z.unknown()).optional(),
    })
    .parse(input);
  return `${entry.kind}|${entry.action ?? ""}|${entry.actor ?? entry.author ?? ""}|${entry.body ?? ""}|${JSON.stringify(entry.changes ?? [])}`.replaceAll(
    /\b(?:dbs|rec|rr|cm|dg|tl|fld|tm|ws|us|di|de)_[0-9a-f]{20,}/g,
    "<id>",
  );
}

function grantKey(input: unknown): string {
  const { subject } = z
    .object({ subject: z.object({ type: z.string(), name: z.string() }) })
    .parse(input);
  return `${subject.type}|${subject.name}`;
}

/** Equal timestamps have no stable order, so sort only entries and grants by content. */
function comparableOrder(items: readonly unknown[], key: string): readonly unknown[] {
  if (key === "entries") {
    return items.toSorted((left, right) => entryKey(left).localeCompare(entryKey(right)));
  }
  if (key === "grants") {
    return items.toSorted((left, right) => grantKey(left).localeCompare(grantKey(right)));
  }
  return items;
}

/** Makes a trace comparable across workspaces: ids become the order they first appear; times, cursors and the workspace name vanish. */
export function normalizeDatabaseTrace(suffix: string): (outcome: Outcome) => Outcome {
  const seen = new Map<string, string>();
  const idLike = /^(dbs|rec|rr|cm|dg|tl|fld|ag|tm|ws|us|key|mb|di|de)_[A-Za-z0-9_-]{8,}$/;
  const name = (input: string): string => {
    const normalized = input.replaceAll(suffix, "W");
    if (idLike.test(normalized) || /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(normalized)) {
      const label = seen.get(normalized) ?? `<id${seen.size + 1}>`;
      seen.set(normalized, label);
      return label;
    }
    return normalized;
  };
  const walk = (value: unknown, key = ""): unknown => {
    if (Array.isArray(value)) {
      return comparableOrder(value, key).map((item) => walk(item, key));
    }
    if (value !== null && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(value).map(([field, child]) => [name(field), walk(child, field)]),
      );
    }
    if (typeof value === "number" && key.endsWith("At")) return "<time>";
    if (typeof value !== "string") return value;
    if (key === "next" || key === "cursor") return "<cursor>";
    // Ids inside a sentence (for example "First: rec_… must be …") come in no fixed order, so they stay unnumbered.
    // Times in a sentence (a 409 names the updatedAt it found and the one it was given) are milliseconds, 13 digits.
    return name(value)
      .replaceAll(/\b(?:dbs|rec|rr|cm|dg|tl|fld|ag|tm|ws|us|di|de)_[0-9a-f]{20,}/g, "<id>")
      .replaceAll(/\b\d{13}\b/g, "<time>");
  };
  return (result: Outcome): Outcome => ({
    ok: result.ok,
    code: result.code,
    data: walk(result.data),
  });
}
