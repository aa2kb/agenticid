import type { Flag } from "../types";

/** The flags every command takes. */
export const GLOBAL_FLAGS: readonly Flag[] = [
  { name: "json", type: "boolean", description: "Print JSON (the default when output is piped)" },
  {
    name: "workspace",
    type: "string",
    description:
      "Which workspace in ~/.agenticid/config.yaml (overrides AGENTICID_WORKSPACE, current .agenticid and default_workspace)",
  },
  {
    name: "agent",
    type: "string",
    description:
      "Act as this agent ID, with its saved key (overrides AGENTICID_AGENT, current .agenticid and default_agent; without one, the workspace's main key)",
  },
  {
    name: "profile",
    type: "string",
    description:
      "Same as --workspace (its older name); use it on commands with their own --workspace",
  },
  {
    name: "api-url",
    type: "string",
    description: "API address (default: https://app.agenticid.cloud, or AGENTICID_API_URL)",
  },
  { name: "help", type: "boolean", short: "h", description: "Show help for this command" },
];
