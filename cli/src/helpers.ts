import { pretty } from "./render";
import { CliError, EXIT } from "./types";
import type { Context, Flag } from "./types";

/** The API's answers are JSON of many shapes. */
export type Json = any;

export const str = (c: Context, name: string) => c.parsed.flags[name] as string | undefined;
export const bool = (c: Context, name: string) => c.parsed.flags[name] === true;
export const list = (c: Context, name: string) =>
  (c.parsed.flags[name] as string[] | undefined) ?? [];
export const num = (c: Context, name: string) => c.parsed.flags[name] as number | undefined;
export const pos = (c: Context, i: number) => c.parsed.positionals[i];

export const need = (c: Context, name: string) => {
  const value = str(c, name);
  if (value === undefined || value === "") {
    throw new CliError("usage", `--${name} is required`, EXIT.usage);
  }
  return value;
};

/** Prints the answer: JSON as the API sent it, or the human form. */
export function show(c: Context, data: unknown, human: () => string) {
  c.io.out(c.json ? pretty(data) : human());
}

export const query = (params: Record<string, string | number | boolean | undefined>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

export function confirmed(c: Context, what: string) {
  if (!bool(c, "yes")) {
    throw new CliError(
      "usage",
      `${what} cannot be undone. Run it again with --yes to confirm`,
      EXIT.usage,
    );
  }
}

export const YES: Flag = {
  name: "yes",
  type: "boolean",
  description: "Confirm (needed because this cannot be undone)",
};

/** The id in a positional, made safe for a path. */
export function enc(c: Context, i: number) {
  const value = pos(c, i);
  if (!value) throw new CliError("usage", "Missing argument", EXIT.usage);
  return encodeURIComponent(value);
}

/** An agent by id (ag_…), slug or address. */
export async function agentId(c: Context, ref: string): Promise<string> {
  if (ref.startsWith("ag_")) return ref;
  const { agents } = (await c.call(
    "GET",
    `/v1/agents${query({ q: ref.split("@")[0]!.split(".")[0], limit: 200 })}`,
  )) as Json;
  const found = agents.find((a: Json) => a.slug === ref || a.address === ref);
  if (!found) throw new CliError("not_found", `No agent "${ref}" in your workspace`, EXIT.refused);
  return found.id;
}
