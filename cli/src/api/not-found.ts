import { CliError, EXIT } from "../types";

/** The error when a name points to nothing in the workspace. */
export function notFound(message: string): CliError {
  return new CliError("not_found", message, { exit: EXIT.refused });
}
