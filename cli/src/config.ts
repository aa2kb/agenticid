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
import { parse, stringify } from "yaml";

import { CliError, EXIT } from "./types";
import type { Io } from "./types";

export const DEFAULT_API_URL = "https://app.agenticid.cloud";
export const CONFIG_FILE = "config.yaml";
export const DEFAULT_WORKSPACE = "default";

export type AgentEntry = { api_key: string; name?: string };
export type Workspace = {
  api_url?: string;
  main_key?: string;
  default_agent?: string;
  agents?: Record<string, AgentEntry>;
};
export type Config = { default_workspace?: string; workspaces: Record<string, Workspace> };

const HEADER =
  "# AgenticID CLI sign-ins. Keep this file private: it holds keys.\n# Docs: https://agenticid.cloud/docs/setup/authentication\n";

export const configPath = (io: Io) => `${io.configDir}/${CONFIG_FILE}`;

const invalid = (io: Io) =>
  new CliError(
    "invalid_config",
    `${configPath(io)} is not a valid AgenticID config. Fix or remove it, then run agenticid login`,
    EXIT.usage,
  );
const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);
const optString = (v: unknown) => v === undefined || (typeof v === "string" && v.length > 0);

/** A missing file is an empty config. A file that is there but malformed stops the command: keys are never guessed. */
export async function readConfig(io: Io): Promise<Config> {
  let text: string;
  try {
    text = new TextDecoder().decode(await io.readFile(configPath(io)));
  } catch {
    return { workspaces: {} };
  }
  let raw: unknown;
  try {
    raw = text.trim() ? parse(text) : {};
  } catch {
    throw invalid(io);
  }
  if (raw === null) raw = {};
  if (!isRecord(raw) || !optString(raw.default_workspace)) throw invalid(io);
  const workspaces = raw.workspaces ?? {};
  if (!isRecord(workspaces)) throw invalid(io);
  for (const workspace of Object.values(workspaces)) {
    if (
      !isRecord(workspace) ||
      !optString(workspace.api_url) ||
      !optString(workspace.main_key) ||
      !optString(workspace.default_agent)
    ) {
      throw invalid(io);
    }
    const agents = workspace.agents ?? {};
    if (!isRecord(agents)) throw invalid(io);
    for (const entry of Object.values(agents)) {
      if (
        !isRecord(entry) ||
        typeof entry.api_key !== "string" ||
        !entry.api_key ||
        !optString(entry.name)
      ) {
        throw invalid(io);
      }
    }
  }
  return {
    ...(raw.default_workspace ? { default_workspace: raw.default_workspace as string } : {}),
    workspaces: workspaces as Record<string, Workspace>,
  };
}

/** Written by io.writeFile, which creates the folder as 0700 and the file as 0600. Empty parts are left out. */
export async function writeConfig(io: Io, config: Config): Promise<void> {
  const workspaces: Record<string, Workspace> = {};
  for (const [name, p] of Object.entries(config.workspaces)) {
    const agents = p.agents && Object.keys(p.agents).length > 0 ? p.agents : undefined;
    workspaces[name] = {
      ...(p.api_url ? { api_url: p.api_url } : {}),
      ...(p.main_key ? { main_key: p.main_key } : {}),
      ...(p.default_agent ? { default_agent: p.default_agent } : {}),
      ...(agents ? { agents } : {}),
    };
  }
  const body = {
    ...(config.default_workspace ? { default_workspace: config.default_workspace } : {}),
    workspaces,
  };
  await io.writeFile(configPath(io), new TextEncoder().encode(HEADER + stringify(body)));
}

/** What a `.agenticid` file in the current folder selects. It never holds a key or a server address. */
export type FolderSelection = { workspace?: string | undefined; agent?: string | undefined };

/** Only a missing file (or a folder of that name, like ~/.agenticid itself) falls through. Never echo file contents in errors. */
export async function folderSelection(io: Io): Promise<FolderSelection | undefined> {
  if (!io.folderFile) return;
  try {
    const bytes = await io.folderFile();
    if (!bytes) return;
    const parsed: unknown = parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!isRecord(parsed)) throw new Error();
    const keys = Object.keys(parsed);
    // "profile" is the older name of "workspace".
    if (
      keys.length === 0 ||
      keys.some((k) => k !== "workspace" && k !== "profile" && k !== "agent") ||
      ("workspace" in parsed && "profile" in parsed)
    ) {
      throw new Error();
    }
    for (const k of keys) {
      const v = parsed[k];
      if (typeof v !== "string" || !v.trim() || v !== v.trim()) throw new Error();
    }
    const { workspace, profile, agent } = parsed as Record<string, string | undefined>;
    return {
      ...((workspace ?? profile) ? { workspace: workspace ?? profile } : {}),
      ...(agent ? { agent } : {}),
    };
  } catch {
    throw new CliError(
      "invalid_folder",
      'Expected a readable .agenticid file with only workspace and/or agent, like {"workspace":"acme","agent":"ag_123"}',
      EXIT.usage,
    );
  }
}

/** The first characters of a key, enough to recognise it. */
export const mask = (key: string | undefined) => (key ? `${key.slice(0, 10)}…` : undefined);
