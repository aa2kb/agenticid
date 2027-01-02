import { CliError, EXIT } from "../types";

/** The error for a command that needs a key when there is none. */
export function notSignedIn(): CliError {
  return new CliError(
    "not_signed_in",
    "Not signed in. Run `agenticid login --workspace <workspace> --agent <agent-id>` (or `--main`), or set AGENTICID_API_KEY",
    { exit: EXIT.signIn },
  );
}
