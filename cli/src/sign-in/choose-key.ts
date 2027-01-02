import type { Workspace } from "../config/config";
import type { CommandLine } from "../run/read-command-line";
import { CliError, EXIT } from "../types";
import type { Context } from "../types";
import type { Place } from "./choose-place";

/** The key in use, where it came from and the agent it was saved under. */
export type ChosenKey = Pick<Context, "key" | "keySource" | "agent">;

const NO_KEY: ChosenKey = { key: null, keySource: null, agent: null };

function readMainKey(saved: Workspace | undefined): ChosenKey | undefined {
  const key = saved?.main_key;
  return key === undefined ? undefined : { key, keySource: "main", agent: null };
}

function readAgentKey(
  saved: Workspace | undefined,
  agent: string | undefined,
): ChosenKey | undefined {
  const key = agent === undefined ? undefined : saved?.agents?.[agent]?.api_key;
  return key === undefined || agent === undefined ? undefined : { key, keySource: "agent", agent };
}

/** Whether the command reads for another agent, which takes the main key. */
function hasTarget({ command, parsed }: CommandLine): boolean {
  const { agent } = parsed.flags;
  const own = command.flags.some((flag) => flag.name === "agent");
  return own && typeof agent === "string" && agent.trim() !== "";
}

/** The key of an agent that was picked on purpose: it never falls back to another key. */
function readPickedKey(saved: Workspace | undefined, agent: string): ChosenKey {
  return readAgentKey(saved, agent) ?? { ...NO_KEY, agent };
}

function requirePickedKey(chosen: ChosenKey, { workspace, agent = "" }: Place): void {
  if (chosen.key !== null) return;
  throw new CliError(
    "missing_agent",
    `No saved key for agent ${agent} in workspace ${workspace}. Run agenticid login --workspace ${workspace} --agent ${agent}`,
    { exit: EXIT.signIn },
  );
}

/** Chooses the saved key for a command: a picked agent's, the default agent's or the workspace's main key. */
export function chooseKey(line: CommandLine, place: Place, saved?: Workspace): ChosenKey {
  const main = readMainKey(saved);
  if (main && hasTarget(line)) return main;
  if (place.agent === undefined) {
    return readAgentKey(saved, saved?.default_agent) ?? main ?? NO_KEY;
  }
  const chosen = readPickedKey(saved, place.agent);
  if (line.command.auth === true) requirePickedKey(chosen, place);
  return chosen;
}
