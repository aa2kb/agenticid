/** Which backend runs: Cloudflare AI Search reading connected sources (the binding and the token id), else the in-process matcher. */
import { cloudBackend } from "./cloud-backend";
import { connectedFor } from "./connected-for";
import { localInstance } from "./local-instance";
import type { SearchBackend } from "./types";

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
