import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { brandingFor } from "../branding-for";
import { updateBranding } from "../update-branding";
import { CHANGE_BRANDING, READ_BRANDING } from "./branding-operations";

/** Reading and changing the header, colours and logo of a workspace. */
export function brandingRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, READ_BRANDING), async (c) =>
      c.json(await brandingFor(c.var.caller), 200),
    )
    .openapi(mountedRoute(mount, CHANGE_BRANDING), async (c) =>
      c.json(await updateBranding(c.var.caller, c.req.valid("json")), 200),
    );
}
