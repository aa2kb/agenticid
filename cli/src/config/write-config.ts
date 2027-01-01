import { stringify } from "yaml";

import type { Io } from "../types";
import type { Config, Workspace } from "./config";
import { configPath } from "./config-path";

const HEADER =
  "# AgenticID CLI sign-ins. Keep this file private: it holds keys.\n# Docs: https://agenticid.cloud/docs/setup/authentication\n";

type Written = { [Key in keyof Workspace]: Workspace[Key] | undefined };

/** Leaves out what is empty: undefined values are not written. */
function skipEmptyParts({ agents, ...others }: Workspace): Written {
  const hasAgents = Object.keys(agents ?? {}).length > 0;
  return {
    api_url: others.api_url,
    main_key: others.main_key,
    default_agent: others.default_agent,
    agents: hasAgents ? agents : undefined,
  };
}

/** Saves the sign-ins. `io.writeFile` makes the folder and the file readable for their owner only. */
export async function writeConfig(io: Io, config: Config): Promise<void> {
  const workspaces: Record<string, Written> = {};
  for (const [name, workspace] of Object.entries(config.workspaces)) {
    workspaces[name] = skipEmptyParts(workspace);
  }
  const text = stringify({ default_workspace: config.default_workspace, workspaces });
  await io.writeFile(configPath(io), new TextEncoder().encode(`${HEADER}${text}`));
}
