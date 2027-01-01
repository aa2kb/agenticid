import { CLI_SAMPLES } from "../../../backend/lib/api/cli-samples";

/** The API operations (`METHOD /v1/path`) whose CLI sample uses this command. */
export const listOperations = (command: string): readonly string[] =>
  Object.entries(CLI_SAMPLES)
    .filter(([, lines]) => lines.some((line) => `${line} `.startsWith(`${command} `)))
    .map(([operation]) => operation);
