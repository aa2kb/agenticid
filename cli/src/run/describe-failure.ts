import { CliError, EXIT } from "../types";

type Failure = { text: string; exit: number };

/** What the CLI prints for an error, and the exit code it ends with. */
export function describeFailure(error: unknown): Failure {
  if (error instanceof CliError) {
    const { code, message, cooldown, exit } = error;
    return { text: `${JSON.stringify({ error: { code, message }, ...cooldown })}\n`, exit };
  }
  const message = error instanceof Error ? error.message : "Something went wrong";
  return {
    text: `${JSON.stringify({ error: { code: "internal", message } })}\n`,
    exit: EXIT.usage,
  };
}
