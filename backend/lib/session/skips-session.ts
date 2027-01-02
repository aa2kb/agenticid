import { SIGN_OUT_PATH } from "@/lib/brand";
import { isSiteHost } from "@/lib/hosts/is-site-host";
import { isRetiredAppPath } from "@/lib/is-retired-app-path";

const PATHS: ReadonlySet<string> = new Set(["/api/webhooks/clerk", "/mcp", SIGN_OUT_PATH]);

/**
 * Whether a request is answered without looking at a Clerk session:
 * - The agent API and MCP server know only agent keys (backend/lib/keys/actor.ts), Git only its own tokens
 *   (backend/lib/repos/git.ts) and the webhook only Clerk's signature, so no CSRF either.
 * - The apex serves public docs and agent endpoints. Browser sessions and handshakes belong to the app origin.
 * - /sign-out only expires cookies, so a stale session must not send it through a handshake first.
 * - The retired /app paths are a plain 404 in every session state, so a stale session must not be sent round a handshake either.
 */
export function skipsSession(url: URL, path: string): boolean {
  return (
    PATHS.has(path) ||
    path.startsWith("/v1/") ||
    path.startsWith("/git/") ||
    isRetiredAppPath(path) ||
    isSiteHost(url)
  );
}
