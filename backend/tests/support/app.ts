/**
 * The app as Void wires it (global middleware, then the route or page loader), on a plain Hono app for tests.
 * Add a line in app-routes/ for each route or page loader a test calls.
 */
import { Hono } from "hono";

import hostsMiddleware from "../../middleware/00.hosts";
import clerkMiddleware from "../../middleware/01.clerk";
import { consoleRoutes } from "./app-routes/console-routes";
import { pageRoutes } from "./app-routes/page-routes";
import { publicRoutes } from "./app-routes/public-routes";
import { screenRoutes } from "./app-routes/screen-routes";
import { sessionCookie } from "./session-cookie";

export const TEST_ORIGIN = "https://app.example.com";

const app = new Hono().use("*", hostsMiddleware as never).use("*", clerkMiddleware as never);

for (const [methods, path, handler] of [
  ...screenRoutes,
  ...publicRoutes,
  ...consoleRoutes,
  ...pageRoutes,
]) {
  /** Void turns a handler's return value into a response; plain Hono needs it done here. */
  app.on([...methods], path, async (context) => {
    const result = await handler(context as never);
    return result instanceof Response ? result : context.json(result ?? null);
  });
}

type Options = {
  origin?: string | undefined;
  bearer?: string | undefined;
  cookie?: string | undefined;
  document?: boolean | undefined;
  method?: "POST" | "PATCH" | "PUT" | "DELETE" | undefined;
  body?: string | Uint8Array | undefined;
  headers?: Record<string, string> | undefined;
};

/** Sends a request. `origin`: another host than the app's; `bearer`: Authorization token; `cookie`: __session token; `document`: a browser page load. */
export function request(
  path: string,
  { origin = TEST_ORIGIN, bearer, cookie, document, method, body, headers: extra }: Options = {},
): Promise<Response> | Response {
  const headers = new Headers(extra);
  if (bearer) headers.set("authorization", `Bearer ${bearer}`);
  if (cookie) headers.set("cookie", sessionCookie(cookie));
  if (document) {
    headers.set("accept", "text/html");
    headers.set("sec-fetch-dest", "document");
  }
  return app.request(`${origin}${path}`, {
    headers,
    ...(method ? { method } : {}),
    ...(body === undefined ? {} : { body: body as BodyInit }),
  });
}
