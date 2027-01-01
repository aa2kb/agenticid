import { usageError } from "../flags/usage-error";
import type { Context } from "../types";

/** Reads the item a command works on: its reference or its permanent link. */
export function readReference({ parsed }: Context): string {
  const [reference = ""] = parsed.positionals;
  if (reference !== "") return reference;
  throw usageError("Give the item's reference or permanent link");
}
