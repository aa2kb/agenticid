import { readText } from "../flags/read-text";
import type { Context } from "../types";

type Owner = { agent: string | undefined };

/** Reads whose calendar or tasks a command works on. */
export function readOwner(context: Context): Owner {
  return { agent: readText(context, "agent") };
}
