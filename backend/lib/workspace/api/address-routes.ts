import { OpenAPIHono } from "@hono/zod-openapi";

import { invalidRequest } from "../../api/invalid";
import { mountedRoute } from "../../api/mounted-route";
import type { Mount } from "../../api/mounted-route";
import type { ApiEnv } from "../../api/route";
import { address } from "../address";
import { availability } from "../availability";
import { changeAddress } from "../change-address";
import type { AddressCooldown } from "../change-address";
import { CHANGE_ADDRESS, CHECK_ADDRESS, READ_ADDRESS } from "./address-operations";

const SECOND_MS = 1000;

/** How long to wait, in whole seconds, as `Retry-After` wants it. */
function retryAfter({ nextAllowedAt, serverTime }: AddressCooldown): string {
  return String(Math.ceil((Date.parse(nextAllowedAt) - Date.parse(serverTime)) / SECOND_MS));
}

/** Checking, reading and changing the address of a workspace. */
export function addressRoutes(mount: Mount): OpenAPIHono<ApiEnv> {
  return new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest })
    .openapi(mountedRoute(mount, CHECK_ADDRESS), async (c) =>
      c.json(await availability(c.req.valid("query").slug), 200),
    )
    .openapi(mountedRoute(mount, READ_ADDRESS), async (c) =>
      c.json(await address(c.var.caller), 200),
    )
    .openapi(mountedRoute(mount, CHANGE_ADDRESS), async (c) => {
      const result = await changeAddress(c.var.caller, c.req.valid("json"));
      if (!("error" in result)) return c.json(result, 200);
      c.header("Retry-After", retryAfter(result));
      return c.json(result, 429);
    });
}
