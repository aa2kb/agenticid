/** Which backend runs: Cloudflare AI Search reading connected sources (the binding and the token id), else the in-process matcher. */
import { env } from "void/env";

import { cloudflareBackend } from "./cloudflare";
import type { AiSearchBinding } from "./cloudflare";
import { collectLocal } from "./collect";
import { localBackend } from "./local";
import type { LocalBackend } from "./local";
import type { SearchBackend } from "./types";

let override: SearchBackend | null = null;
let overrideWorkspaces: ReadonlySet<string> | undefined;
/** Tests set the backend (and, for one with connected sources, the workspaces it serves; all when omitted); pass null to go back to the configured one. */
export const useBackend = (backend: SearchBackend | null, workspaces?: readonly string[]) => {
  override = backend;
  overrideWorkspaces = workspaces ? new Set(workspaces) : undefined;
};

/** Only an explicit standalone "all" enables every workspace. Missing or invalid release settings fail closed. */
export function includesWorkspace(setting: string | undefined, workspaceId: string): boolean {
  if (!/^ws_[A-Za-z0-9_]+$/.test(workspaceId)) return false;
  return setting === "all" || setting === workspaceId;
}

export const connectedFor = (workspaceId: string): boolean =>
  override
    ? !overrideWorkspaces || overrideWorkspaces.has(workspaceId)
    : includesWorkspace(env.AI_SEARCH_WORKSPACES, workspaceId);

let local: LocalBackend | null = null;
export const localInstance = (): LocalBackend => (local ??= localBackend(collectLocal));

async function binding(): Promise<AiSearchBinding | null> {
  try {
    const module = "cloudflare:workers";
    const { env: bindings } = (await import(/* @vite-ignore */ module)) as {
      env: Record<string, unknown>;
    };
    return (bindings.AI_SEARCH as AiSearchBinding | undefined) ?? null;
  } catch {
    return null;
  }
}

let cloud: SearchBackend | null | undefined;

/**
 * The backend that serves a workspace. With Cloudflare configured, a workspace outside the configured scope gets the built-in matcher.
 * Without a workspace (the background job) it is the configured backend.
 */
export async function searchBackend(workspaceId?: string): Promise<SearchBackend> {
  const configured = await configuredBackend();
  if (workspaceId !== undefined && configured.connected && !connectedFor(workspaceId)) {
    return localInstance();
  }
  return configured;
}

async function configuredBackend(): Promise<SearchBackend> {
  if (override) return override;
  if (cloud === undefined) {
    const tokenId = env.AI_SEARCH_TOKEN_ID;
    const found = tokenId ? await binding() : null;
    cloud = found && tokenId ? cloudflareBackend(found, { tokenId }) : null;
  }
  return cloud ?? localInstance();
}
