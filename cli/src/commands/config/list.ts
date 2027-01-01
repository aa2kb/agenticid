import { DEFAULT_API_URL, DEFAULT_WORKSPACE } from "../../config/config";
import type { Config, Workspace } from "../../config/config";
import { configPath } from "../../config/config-path";
import { maskKey } from "../../config/mask-key";
import { readConfig } from "../../config/read-config";
import { drawTable } from "../../output/draw-table";
import { showAnswer } from "../../output/show-answer";
import type { Command } from "../../types";

type ListedAgent = { id: string; name: string | null; key: string };

type Listed = {
  name: string;
  default: boolean;
  apiUrl: string;
  mainKey: string | null;
  defaultAgent: string | null;
  agents: ListedAgent[];
};

function listAgents({ agents }: Workspace): ListedAgent[] {
  return Object.entries(agents ?? {}).map(([id, { api_key: key, name = null }]) => ({
    id,
    name,
    key: maskKey(key),
  }));
}

function listWorkspaces(config: Config): Listed[] {
  const chosen = config.default_workspace ?? DEFAULT_WORKSPACE;
  return Object.entries(config.workspaces).map(([name, workspace]) => ({
    name,
    default: name === chosen,
    apiUrl: workspace.api_url ?? DEFAULT_API_URL,
    mainKey: workspace.main_key === undefined ? null : maskKey(workspace.main_key),
    defaultAgent: workspace.default_agent ?? null,
    agents: listAgents(workspace),
  }));
}

function drawKeys(workspace: Listed): string[][] {
  const { apiUrl, mainKey, defaultAgent, agents } = workspace;
  const name = `${workspace.name}${workspace.default ? " *" : ""}`;
  const main = mainKey === null ? [] : [[name, "main", "", mainKey, apiUrl]];
  const others = agents.map((agent) => [
    name,
    agent.id === defaultAgent ? `${agent.id} *` : agent.id,
    agent.name ?? "",
    agent.key,
    apiUrl,
  ]);
  return [...main, ...others];
}

function describeKeys(workspaces: readonly Listed[]): string {
  const rows = workspaces.flatMap((workspace) => drawKeys(workspace));
  if (rows.length === 0) return "No saved keys. Run agenticid login\n";
  return `${drawTable(rows, ["WORKSPACE", "AGENT", "NAME", "KEY", "API"])}* default\n`;
}

/** `agenticid config list`. */
export const configList: Command = {
  path: ["config", "list"],
  summary: "Show saved workspaces, main keys and agent keys (keys masked)",
  example: "agenticid config list",
  positionals: [],
  flags: [],
  run: async (context) => {
    const config = await readConfig(context.io);
    const file = configPath(context.io);
    const workspaces = listWorkspaces(config);
    const defaultWorkspace = config.default_workspace ?? null;
    showAnswer(
      context,
      { file, defaultWorkspace, workspaces },
      () => `${file}\n${describeKeys(workspaces)}`,
    );
  },
};
