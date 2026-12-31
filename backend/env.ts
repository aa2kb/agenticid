/**
 * Environment schema (https://void.cloud/guide/env-vars). Local development reads Clerk settings from the shell (never written to disk). Production: CLERK_SECRET_KEY is a Worker secret set
 * by the deploy workflow; VITE_CLERK_PUBLISHABLE_KEY is public and baked in at build time.
 */
import { defineEnv, string } from "void/env";

export default defineEnv({
  CUTOVER_READ_ONLY: string().optional(),
  /**
   * Clerk secret key: verifies sessions (JWKS) and runs Clerk's handshake for page requests.
   * Optional only because Void 1.13.1 stops the dev server ("Worker var … conflicts with a Cloudflare binding")
   * when a required server key also has a shell value. clerkKeys() still refuses to run without it.
   */
  CLERK_INSTANCE_ID: string().optional(),
  CLERK_WEBHOOK_SIGNING_SECRET: string().optional(),
  CLERK_SECRET_KEY: string().optional(),
  /** Optional PEM public key of the Clerk instance: verifies sessions without fetching the JWKS. */
  CLERK_JWT_KEY: string().optional(),
  /**
   * Who may create a workspace: comma-separated emails, or "*" for any signed-in user. Unset or empty: nobody
   * (self-serve sign-up comes in M5).
   */
  WORKSPACE_CREATORS: string().optional(),
  /**
   * "on" once incoming mail is routed to this Worker (set by DevSecOps). Anything else: the console says that mail
   * delivery is not switched on yet.
   */
  MAIL_DELIVERY: string().optional(),
  /** Only the routing rules of this zone. Never use a deployment credential. */
  MAIL_ROUTING_ZONE_ID: string().optional(),
  MAIL_ROUTING_TOKEN: string().optional(),
  /**
   * Drive storage (docs/decisions/drive-storage-and-access.md). One private R2 bucket per drive cannot be reached through
   * bindings, so the Worker uses R2's S3 API with a dedicated R2-only token (never the deploy token). All three are
   * Worker secrets set by the deploy workflow. Without them Drive answers 503 `storage_unavailable`.
   */
  R2_ACCOUNT_ID: string().optional(),
  R2_ACCESS_KEY_ID: string().optional(),
  R2_SECRET_ACCESS_KEY: string().optional(),
  /** "binding": local development keeps drive files in the app's own STORAGE bucket instead of one bucket per drive. */
  DRIVE_STORAGE_MODE: string().optional(),
  /**
   * Databases (docs/decisions/databases-d1-access.md). Every database is a D1 database of its own, created and queried
   * at run time through Cloudflare's REST API with a dedicated D1-only token (a binding cannot open databases that did
   * not exist when the Worker was deployed). Both are Worker secrets set by the deploy workflow. Without them Databases
   * answers 503 `databases_unavailable`.
   */
  D1_ACCOUNT_ID: string().optional(),
  D1_API_TOKEN: string().optional(),
  /**
   * Workspace search (docs/decisions/search-ai-search.md). The Worker reaches Cloudflare AI Search through the namespace binding
   * `AI_SEARCH` (void.config.ts), and each instance reads its connected source (a drive's R2 bucket or a D1 query) with a service
   * token registered in AI Search; this is the id of that registration (not a secret). Without it, search uses the built-in matcher.
   */
  AI_SEARCH_TOKEN_ID: string().optional(),
  /**
   * Connected search scope. Use one workspace id, "all" for general availability or unset for keyword search.
   */
  AI_SEARCH_WORKSPACES: string().optional(),
  /** Clerk publishable key (public): ClerkProvider in the browser and the Frontend API host on the server. */
  VITE_CLERK_PUBLISHABLE_KEY: string(),
});
