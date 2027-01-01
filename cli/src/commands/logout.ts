import type { Config } from "../config/config";
import { dropEntry } from "../config/drop-entry";
import { MAIN_FLAG } from "../config/main-flag";
import { readConfig } from "../config/read-config";
import { writeConfig } from "../config/write-config";
import { isOn } from "../flags/is-on";
import { showAnswer } from "../output/show-answer";
import type { Command, Context } from "../types";

function forgetAll(config: Config): string[] {
  const names = Object.keys(config.workspaces);
  config.workspaces = {};
  delete config.default_workspace;
  return names;
}

function forgetMainKey(config: Config, name: string): string[] {
  const workspace = config.workspaces[name];
  if (workspace?.main_key === undefined) return [];
  delete workspace.main_key;
  return [`${name} main key`];
}

function forgetAgent(config: Config, name: string, agent: string): string[] {
  const workspace = config.workspaces[name];
  if (!workspace) return [];
  const isSaved = workspace.agents?.[agent] !== undefined;
  workspace.agents = dropEntry(workspace.agents, agent);
  if (workspace.default_agent === agent) delete workspace.default_agent;
  return isSaved ? [`${name} agent ${agent}`] : [];
}

function forgetWorkspace(config: Config, name: string): string[] {
  const isSaved = config.workspaces[name] !== undefined;
  config.workspaces = dropEntry(config.workspaces, name);
  if (config.default_workspace === name) delete config.default_workspace;
  return isSaved ? [name] : [];
}

/** Forgets what the flags name, and returns what was saved of it. */
function forgetKeys(context: Context, config: Config): string[] {
  const { workspace, chosenAgent } = context;
  if (isOn(context, "all")) return forgetAll(config);
  if (isOn(context, "main")) return forgetMainKey(config, workspace);
  if (chosenAgent !== null) return forgetAgent(config, workspace, chosenAgent);
  return forgetWorkspace(config, workspace);
}

/** `agenticid logout`. */
export const logoutCommand: Command = {
  path: ["logout"],
  summary: "Forget saved keys: one agent's, the main key, a whole workspace or everything",
  example:
    "agenticid logout --workspace acme --agent ag_0123456789abcdef   (or: --main, or no flag for the whole workspace, or --all)",
  positionals: [],
  flags: [{ name: "all", type: "boolean", description: "Forget every workspace" }, MAIN_FLAG],
  run: async (context) => {
    const config = await readConfig(context.io);
    const loggedOut = forgetKeys(context, config);
    await writeConfig(context.io, config);
    showAnswer(context, { loggedOut }, () =>
      loggedOut.length > 0 ? `Signed out of ${loggedOut.join(", ")}\n` : "Nothing was saved\n",
    );
  },
};
