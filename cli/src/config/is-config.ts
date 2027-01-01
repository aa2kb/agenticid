import { isRecord } from "@/lib/is-record";

import type { AgentEntry, Config, Workspace } from "./config";

function isOptionalText(value: unknown): value is string | undefined {
  return value === undefined || (typeof value === "string" && value !== "");
}

function isAgentEntry(value: unknown): value is AgentEntry {
  if (!isRecord(value)) return false;
  return typeof value.api_key === "string" && value.api_key !== "" && isOptionalText(value.name);
}

function isWorkspace(value: unknown): value is Workspace {
  if (!isRecord(value)) return false;
  const agents = value.agents ?? {};
  return (
    [value.api_url, value.main_key, value.default_agent].every((text) => isOptionalText(text)) &&
    isRecord(agents) &&
    Object.values(agents).every((entry) => isAgentEntry(entry))
  );
}

/** Whether a parsed file holds sign-ins as the CLI saves them. */
export function isConfig(value: unknown): value is Config {
  if (!isRecord(value) || !isOptionalText(value.default_workspace)) return false;
  return (
    isRecord(value.workspaces) &&
    Object.values(value.workspaces).every((workspace) => isWorkspace(workspace))
  );
}
