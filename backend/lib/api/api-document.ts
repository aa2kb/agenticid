import { dataPath } from "../keys/data-path";
import { CLERK_WEBHOOK_DESCRIPTION } from "./clerk-webhook-description";
import { publicRoutes } from "./public-routes";
import { withCliSamples } from "./with-cli-samples";

const DOCUMENT = {
  openapi: "3.1.0",
  info: {
    title: "AgenticID API",
    version: "1",
    description:
      "Identities and real email for AI agents. Send an agent key as `Authorization: Bearer <key>`. Errors are `{ error: { code, message } }`. Operations that have a command show the matching `agenticid` command line next to the HTTP request. Guides, setup and the full command-line reference: https://agenticid.cloud/docs",
  },
  servers: [{ url: "https://app.agenticid.cloud", description: "Production" }],
};

/** The `?agent=` of every read of an agent's data: key-identity.ts reads it, so no route declares it. */
const AGENT_SELECTOR = {
  in: "query" as const,
  name: "agent",
  schema: { type: "string" as const },
  description:
    "Read data for this agent id or slug. Another agent requires Admin in the same workspace.",
};

export type ApiDocument = ReturnType<typeof publicRoutes.getOpenAPI31Document>;

/** The OpenAPI document, with the CLI equivalent of each operation as `x-codeSamples` (cli-samples.ts). */
export function apiDocument(): ApiDocument {
  const doc = publicRoutes.getOpenAPI31Document(DOCUMENT);
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    if (item.get && dataPath(path)) (item.get.parameters ??= []).push(AGENT_SELECTOR);
  }
  return withCliSamples({
    ...doc,
    paths: { ...doc.paths, "/api/webhooks/clerk": CLERK_WEBHOOK_DESCRIPTION },
  });
}
