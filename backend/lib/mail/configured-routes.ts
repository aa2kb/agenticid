import { env } from "void/env";

import { client } from "./routing";
import type { Routes } from "./routing";
import { routingUnavailable } from "./routing-unavailable";

const ZONE_ID = /^[a-f0-9]{32}$/;

/**
 * The mail routes of this installation. Null when it has none to manage: local and self-hosted installations can manage their
 * own inbound provider. Refuses a half-finished configuration.
 */
export function configuredRoutes(): Routes | null {
  const { MAIL_ROUTING_ZONE_ID: zone, MAIL_ROUTING_TOKEN: token, MAIL_DELIVERY: delivery } = env;
  if (!zone && !token && delivery !== "on") return null;
  if (!zone || !ZONE_ID.test(zone) || !token) throw routingUnavailable();
  return client(zone, token);
}
