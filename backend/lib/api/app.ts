/**
 * The public agent API (/v1, docs/agent-api.md): one OpenAPI app, mounted by routes/v1/[...path].ts. It knows only
 * agent keys; the console's Clerk session is never read here.
 */
import { OpenAPIHono } from "@hono/zod-openapi";
import { cors } from "hono/cors";

import { SITE_URL } from "@/lib/brand";

import { apiDocument } from "./api-document";
import { apiNotFound } from "./api-not-found";
import { onApiError } from "./on-api-error";
import { publicRoutes } from "./public-routes";
import type { ApiEnv } from "./route";

const DAY_SECONDS = 24 * 60 * 60;

export const api = new OpenAPIHono<ApiEnv>();

// The API reference (https://agenticid.cloud/docs/api-reference) can send "Try it" requests from the browser. Keys travel in
// the Authorization header, never in cookies, so only that one origin is allowed.
api.use(
  "/v1/*",
  cors({
    origin: SITE_URL,
    allowMethods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
    allowHeaders: ["authorization", "content-type"],
    maxAge: DAY_SECONDS,
  }),
);
api.use("*", async (c, next) => {
  await next();
  if (!c.res.headers.has("cache-control")) c.header("cache-control", "no-store");
});
api.route("/", publicRoutes);
api.get("/v1/openapi.json", (c) => c.json(apiDocument()));
api.notFound(apiNotFound);
api.onError(onApiError);
