import { CliError, EXIT } from "../types";
import type { Context } from "../types";

/** Reads the session of a signed-in member from the environment. */
export function readSessionToken({ io }: Context): string {
  const token = io.env.AGENTICID_SESSION_TOKEN?.trim() ?? "";
  if (token !== "") return token;
  throw new CliError(
    "not_signed_in",
    "Set AGENTICID_SESSION_TOKEN to a short-lived member session",
    { exit: EXIT.signIn },
  );
}
