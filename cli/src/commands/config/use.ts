import type { Config, Workspace } from "../../config/config";
import { MAIN_FLAG } from "../../config/main-flag";
import { readConfig } from "../../config/read-config";
import { writeConfig } from "../../config/write-config";
import { isOn } from "../../flags/is-on";
import { readText } from "../../flags/read-text";
import { usageError } from "../../flags/usage-error";
import { showAnswer } from "../../output/show-answer";
import { CliError, EXIT } from "../../types";
import type { Command } from "../../types";

function missing(code: string, message: string): CliError {
  return new CliError(code, message, { exit: EXIT.signIn });
}

function findWorkspace(config: Config, name: string): Workspace {
  const workspace = config.workspaces[name];
  if (workspace) return workspace;
  throw missing(
    "missing_workspace",
    `No saved workspace ${name}. Run agenticid login --workspace ${name}`,
  );
}

function chooseAgent(workspace: Workspace, agent: string, name: string): void {
  if (!workspace.agents?.[agent]) {
    throw missing("missing_agent", `No saved key for agent ${agent} in workspace ${name}`);
  }
  workspace.default_agent = agent;
}

function chooseMainKey(workspace: Workspace, name: string): void {
  if (workspace.main_key === undefined) {
    throw missing(
      "missing_main",
      `No main key in workspace ${name}. Run agenticid login --workspace ${name} --main`,
    );
  }
  delete workspace.default_agent;
}

function describeChoice({ default_agent: agent, main_key: key }: Workspace): string {
  if (agent !== undefined) return `agent ${agent}`;
  return key === undefined ? "no key yet" : "main key";
}

/** `agenticid config use`. */
export const configUse: Command = {
  path: ["config", "use"],
  summary: "Set the default workspace, and its default agent (--agent) or the main key (--main)",
  example: "agenticid config use --workspace acme --agent ag_0123456789abcdef",
  positionals: [],
  flags: [MAIN_FLAG],
  run: async (context) => {
    const name = context.workspace;
    const config = await readConfig(context.io);
    const workspace = findWorkspace(config, name);
    const agent = readText(context, "agent")?.trim() ?? "";
    const isMain = isOn(context, "main");
    if (agent !== "" && isMain) throw usageError("Use --main or --agent, not both");
    if (agent !== "") chooseAgent(workspace, agent, name);
    if (isMain) chooseMainKey(workspace, name);
    config.default_workspace = name;
    await writeConfig(context.io, config);
    const answer = { defaultWorkspace: name, defaultAgent: workspace.default_agent ?? null };
    showAnswer(context, answer, () => `Default workspace ${name} (${describeChoice(workspace)})\n`);
  },
};
