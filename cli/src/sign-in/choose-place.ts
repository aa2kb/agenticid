import { DEFAULT_WORKSPACE } from "../config/config";
import type { Config } from "../config/config";
import { readFolder } from "../config/read-folder";
import type { FolderSelection as Choice } from "../config/read-folder";
import type { CommandLine } from "../run/read-command-line";
import { CliError, EXIT } from "../types";
import type { Io } from "../types";

/** The workspace to work in, and the agent the person picked on purpose, if any. */
export type Place = { workspace: string; agent: string | undefined };

const NO_CHOICE: Choice = { workspace: undefined, agent: undefined };

function readFilled(value: unknown): string | undefined {
  const text = typeof value === "string" ? value.trim() : "";
  return text === "" ? undefined : text;
}

/** Reads a flag every command takes. A command with its own flag of that name (a read for another agent) keeps that meaning. */
function readGlobal({ command, parsed }: CommandLine, name: string): string | undefined {
  const own = command.flags.some((flag) => flag.name === name);
  return own ? undefined : readFilled(parsed.flags[name]);
}

function readChoice(line: CommandLine, { env }: Io): Choice {
  return {
    workspace:
      readGlobal(line, "workspace") ??
      readFilled(line.parsed.flags.profile) ??
      readFilled(env.AGENTICID_WORKSPACE) ??
      readFilled(env.AGENTICID_PROFILE),
    agent: readGlobal(line, "agent") ?? readFilled(env.AGENTICID_AGENT),
  };
}

/** Whether the .agenticid of the current folder counts. Login never takes its destination or server from a folder nobody checked. */
function usesFolder({ command, parsed }: CommandLine, { env }: Io): boolean {
  if (readFilled(env.AGENTICID_API_KEY) !== undefined) return false;
  const [group] = command.path;
  if (group === "logout") return parsed.flags.all !== true;
  return command.auth === true || group === "mcp";
}

/** What the folder selects, when the person picked nothing. It must name a workspace that is saved. */
async function readFolderChoice(line: CommandLine, io: Io, config: Config): Promise<Choice> {
  const folder = usesFolder(line, io) ? await readFolder(io) : undefined;
  const { workspace } = folder ?? {};
  if (workspace === undefined || config.workspaces[workspace]) return folder ?? NO_CHOICE;
  throw new CliError(
    "missing_workspace",
    "No saved workspace for .agenticid. Run agenticid login --workspace <name>",
    { exit: EXIT.signIn },
  );
}

/** Chooses the workspace and agent: the command line first, then the environment, the folder and the saved default. */
export async function choosePlace(line: CommandLine, io: Io, config: Config): Promise<Place> {
  const typed = readChoice(line, io);
  const isOpen = typed.workspace === undefined && typed.agent === undefined;
  const { workspace, agent } = isOpen ? await readFolderChoice(line, io, config) : typed;
  return { workspace: workspace ?? config.default_workspace ?? DEFAULT_WORKSPACE, agent };
}
