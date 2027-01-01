import type { Config, Workspace } from "./config";

/** The saved workspace of that name. A new one is added when there is none. */
export function openWorkspace(config: Config, name: string): Workspace {
  const workspace = config.workspaces[name] ?? {};
  config.workspaces[name] = workspace;
  return workspace;
}
