/**
 * The public agent API (/v1, docs/agent-api.md): one OpenAPI app, mounted by routes/v1/[...path].ts. It knows only
 * agent keys; the console's Clerk session is never read here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import type { ErrorHandler, NotFoundHandler } from "hono";
import { cors } from "hono/cors";
import { HTTPException } from "hono/http-exception";

import { SITE_URL } from "@/lib/brand";

import { databaseRoutes, keyDatabaseIdentity } from "../databases/routes";
import { keyDriveIdentity } from "../drive/key-drive-identity";
import { driveRoutes } from "../drive/routes";
import { apiError } from "../errors";
import { itemRoutes } from "../items/routes";
import { dataPath } from "../keys/data-path";
import { planningRoutes } from "../planning/routes";
import { rsvpRoutes } from "../planning/rsvp/routes";
import { keyRepoIdentity, repoRoutes } from "../repos/routes";
import { searchRoutes } from "../search/routes";
import { keyTeamIdentity } from "../teams/key-team-identity";
import { teamRoutes } from "../teams/routes";
import { workspaceRoutes, logoRoute } from "../workspace/routes";
import { agentRoutes } from "./agent-routes";
import { withCliSamples } from "./cli-samples";
import { keyRoutes } from "./key-routes";
import { llmsText } from "./llms";
import { mailRoutes } from "./mail-routes";
import { ApiProblem } from "./problem";
import type { ApiEnv } from "./route";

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

/** The refusals of every API app: a thrown ApiProblem becomes `{ error: { code, message } }`. */
export const apiNotFound: NotFoundHandler = (c) => c.json(apiError("not_found", "Not found"), 404);
export const onApiError: ErrorHandler = (error, c) => {
  if (error instanceof ApiProblem) return c.json(apiError(error.code, error.message), error.status);
  // Thrown while reading the request: broken JSON (400) or another content type (415).
  if (error instanceof HTTPException && error.status < 500) {
    return c.json(
      apiError("invalid_request", "Send a JSON body with content-type application/json"),
      error.status,
    );
  }
  console.error(error);
  return c.json(apiError("internal", "Something went wrong"), 500);
};

export const api = new OpenAPIHono<ApiEnv>();

// The API reference (https://agenticid.cloud/docs/api-reference) can send "Try it" requests from the browser. Keys travel in
// the Authorization header, never in cookies, so only that one origin is allowed.
api.use(
  "/v1/*",
  cors({
    origin: SITE_URL,
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    allowHeaders: ["authorization", "content-type"],
    maxAge: 86_400,
  }),
);
api.use("*", async (c, next) => {
  await next();
  if (!c.res.headers.has("cache-control")) c.header("cache-control", "no-store");
});
api.openAPIRegistry.registerComponent("securitySchemes", "agentKey", {
  type: "http",
  scheme: "bearer",
});
api.route("/", agentRoutes);
api.route("/", keyRoutes);
api.route("/", mailRoutes);
api.route("/", driveRoutes("/v1", keyDriveIdentity));
api.route("/", databaseRoutes("/v1", keyDatabaseIdentity));
api.route("/", repoRoutes("/v1", keyRepoIdentity));
api.route("/", teamRoutes("/v1", keyTeamIdentity));
api.route("/", planningRoutes("/v1", keyTeamIdentity));
api.route("/", itemRoutes("/v1", keyTeamIdentity));
api.route("/", searchRoutes("/v1", keyTeamIdentity));
api.route("/", rsvpRoutes());
api.route("/", workspaceRoutes("/v1", keyTeamIdentity, true));
api.route("/", logoRoute);

/** The OpenAPI document, with the CLI equivalent of each operation as `x-codeSamples` (cli-samples.ts). */
export const apiDocument = () => {
  const doc = api.getOpenAPI31Document(DOCUMENT);
  for (const [path, item] of Object.entries(doc.paths ?? {})) {
    if (item?.get && dataPath(path)) {
      (item.get.parameters ??= []).push({
        in: "query",
        name: "agent",
        schema: { type: "string" },
        description:
          "Read data for this agent id or slug. Another agent requires Admin in the same workspace.",
      });
    }
  }
  Object.assign(doc.paths!, {
    "/api/webhooks/clerk": {
      post: {
        operationId: "receiveClerkEvent",
        summary: "Receive a signed Clerk directory event",
        security: [],
        "x-cli": false,
        description:
          "Clerk only. The server verifies the raw body, timestamp, signature and configured instance before synchronizing people, organizations and memberships. No CLI action.",
        parameters: ["svix-id", "svix-timestamp", "svix-signature"].map((name) => ({
          in: "header",
          required: true,
          name,
          schema: { type: "string" },
        })),
        requestBody: {
          required: true,
          content: { "application/json": { schema: { type: "object" } } },
        },
        responses: {
          200: { description: "Applied or already current" },
          400: { description: "Invalid delivery" },
          503: { description: "Retry delivery" },
        },
      },
    },
  });
  return withCliSamples(doc);
};
export const apiLlmsText = (): string => llmsText(apiDocument());

api.get("/v1/openapi.json", (c) => c.json(apiDocument()));
api.notFound(apiNotFound);
api.onError(onApiError);
