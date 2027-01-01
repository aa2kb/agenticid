import type { Context, Flag } from "../types";
import { isOn } from "./is-on";
import { usageError } from "./usage-error";

/** `--yes`, for a command that cannot be undone. */
export const YES_FLAG: Flag = {
  name: "yes",
  type: "boolean",
  description: "Confirm (needed because this cannot be undone)",
};

/** Stops a command that cannot be undone, unless it was run with --yes. */
export function confirmAction(context: Context, action: string): void {
  if (isOn(context, "yes")) return;
  throw usageError(`${action} cannot be undone. Run it again with --yes to confirm`);
}
