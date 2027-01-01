import { requireText } from "../flags/require-text";
import { usageError } from "../flags/usage-error";
import type { Context } from "../types";

/** Reads `--role` for a repository. */
export function readRole(context: Context): string {
  const role = requireText(context, "role");
  if (role === "read" || role === "write") return role;
  throw usageError("--role must be read or write");
}
