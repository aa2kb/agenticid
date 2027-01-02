import { CliError, EXIT } from "../types";

/** The error for a command line that cannot be run as it was typed. */
export function usageError(message: string): CliError {
  return new CliError("usage", message, { exit: EXIT.usage });
}
