/** The server the CLI talks to, unless another one is given. */
export const DEFAULT_API_URL = "https://app.agenticid.cloud";

/** The workspace a sign-in is saved under when none is named. */
export const DEFAULT_WORKSPACE = "default";

/** The saved key of one agent. Its name is a label for people. */
export type AgentEntry = { api_key: string; name?: string };

/** One saved workspace: its server when it is not the default, its main key and the keys of its agents. */
export type Workspace = {
  api_url?: string;
  main_key?: string;
  default_agent?: string;
  agents?: Record<string, AgentEntry> | null;
};

/**
 * The saved sign-ins: one file, ~/.agenticid/config.yaml, readable only by its owner (like ~/.aws).
 *
 *   default_workspace: acme
 *   workspaces:
 *     acme:                         # one workspace
 *       api_url: https://…          # only when not the default server
 *       main_key: ia_live_…         # the workspace's main (admin) key, used when no agent is picked
 *       default_agent: ag_…         # optional
 *       agents:
 *         ag_…:                     # the agent ID, unique across AgenticID
 *           api_key: ia_live_…
 *           name: Billing bot       # a label, for people
 */
export type Config = { default_workspace?: string; workspaces: Record<string, Workspace> };
