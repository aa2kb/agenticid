import { verifyWebhook } from "@clerk/backend/webhooks";

import { logFailure } from "../log-failure";
import type { ClerkEvent } from "./change-for-event";
import { readBoundedBody } from "./read-bounded-body";

const MAX_BYTES = 256 * 1024;

/** The event in a request that Clerk signed moments ago for this instance. Null for anything else. */
export async function verifiedEvent(
  request: Request,
  keys: { signingSecret: string; instanceId: string },
): Promise<ClerkEvent | null> {
  try {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(request.headers.get("svix-id") ?? "")) return null;
    const raw = await readBoundedBody(request, MAX_BYTES);
    if (!raw) return null;
    const event = await verifyWebhook(raw, { signingSecret: keys.signingSecret });
    return event.instance_id === keys.instanceId ? event : null;
  } catch (error) {
    return logFailure("A Clerk event was refused")(error);
  }
}
