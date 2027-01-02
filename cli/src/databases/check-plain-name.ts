import { checkBareName } from "@/lib/databases/check-bare-name";

import { CliError, EXIT } from "../types";

type Checked = { label: "name" | "table key"; place: string; code: string };

const CHECKS: Readonly<Record<"field" | "table", Checked>> = {
  field: { label: "name", place: "name", code: "invalid_field" },
  table: { label: "table key", place: "key", code: "invalid_table" },
};

/**
 * Refuses a name that holds `__` before anything is sent, with the code and words the API answers. Someone who typed
 * the full key then gets the same answer from either one.
 */
export function checkPlainName(name: string, kind: "field" | "table"): void {
  if (!name.includes("__")) return;
  const { label, place, code } = CHECKS[kind];
  const check = checkBareName(name, label);
  if (!check.ok) throw new CliError(code, `${place}: ${check.message}`, { exit: EXIT.refused });
}
