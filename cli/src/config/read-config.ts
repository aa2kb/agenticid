import { parse } from "yaml";

import { isRecord } from "@/lib/is-record";

import { readIfPresent } from "../read-if-present";
import { CliError, EXIT } from "../types";
import type { Io } from "../types";
import type { Config } from "./config";
import { configPath } from "./config-path";
import { isConfig } from "./is-config";

function brokenConfig(io: Io): CliError {
  return new CliError(
    "invalid_config",
    `${configPath(io)} is not a valid AgenticID config. Fix or remove it, then run agenticid login`,
    { exit: EXIT.usage },
  );
}

function parseFile(io: Io, text: string): unknown {
  try {
    return parse(text) ?? {};
  } catch {
    throw brokenConfig(io);
  }
}

/** Reads the saved sign-ins. Without a file there are none. A broken file stops the command: keys are never guessed. */
export async function readConfig(io: Io): Promise<Config> {
  const saved = parseFile(io, (await readIfPresent(io, configPath(io))) ?? "");
  const config = isRecord(saved) ? { ...saved, workspaces: saved.workspaces ?? {} } : saved;
  if (isConfig(config)) return config;
  throw brokenConfig(io);
}
