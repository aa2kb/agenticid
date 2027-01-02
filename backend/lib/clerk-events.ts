import { env } from "void/env";
import { logger } from "void/log";

import { APP_URL } from "@/lib/brand";

import { applyEvent } from "./clerk/apply-event";
import { verifiedEvent } from "./clerk/verified-event";
import { errorKind } from "./error-kind";

const answer = (status: number): Response =>
  new Response(null, { status, headers: { "Cache-Control": "no-store" } });

/** Only the names of events we know go to the log. */
const loggedType = (type: string): string =>
  /^[a-zA-Z]+\.(created|updated|deleted)$/.test(type) ? type : "other";

/** Receives a webhook message from Clerk. 400: not a signed, fresh message for this instance. 503: Clerk sends it again. */
export async function clerkEvent(request: Request): Promise<Response> {
  if (new URL(request.url).origin !== APP_URL || request.method !== "POST") return answer(400);
  const { CLERK_WEBHOOK_SIGNING_SECRET: signingSecret, CLERK_INSTANCE_ID: instanceId } = env;
  if (!signingSecret || !instanceId) return answer(503);
  const event = await verifiedEvent(request, { signingSecret, instanceId });
  if (!event) return answer(400);
  const entry = { type: loggedType(event.type), id: request.headers.get("svix-id") };
  try {
    const result = await applyEvent(event);
    logger.info("Clerk event", { ...entry, result });
    const response = answer(200);
    if (result === "absent") response.headers.set("X-Directory-Result", "absent");
    return response;
  } catch (error) {
    logger.warn("Clerk event will retry", { ...entry, error: errorKind(error) });
    return answer(503);
  }
}
