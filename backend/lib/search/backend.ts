/** Which backend runs: Cloudflare AI Search reading connected sources (the binding and the token id), else the in-process matcher. */
import { cloudBackend } from "./cloud-backend";
import { createCollector } from "./collect";
import { connectedFor } from "./connected-for";
import { localBackend } from "./local";
import type { LocalBackend } from "./local";
import type { SearchBackend } from "./types";

let local: LocalBackend | null = null;
export const localInstance = (): LocalBackend => (local ??= localBackend(createCollector()));

/**
 * The backend that serves a workspace. With Cloudflare configured, a workspace outside the configured scope gets the built-in matcher.
 * Without a workspace (the background job) it is the configured backend.
 */
export async function searchBackend(workspaceId?: string): Promise<SearchBackend> {
  const configured = (await cloudBackend()) ?? localInstance();
  if (workspaceId !== undefined && configured.connected && !connectedFor(workspaceId)) {
    return localInstance();
  }
  return configured;
}
