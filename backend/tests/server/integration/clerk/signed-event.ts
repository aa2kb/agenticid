import { createHmac, randomBytes } from "node:crypto";

import { expect } from "vitest";

import { APP_URL } from "@/lib/brand";
import { clerkEvent } from "@/server/clerk-events";

import { testEnv } from "../../../support/clerk";

const key = randomBytes(32);
const instance = "ins_test";

/** Where Clerk delivers its events. */
export const WEBHOOK_URL = `${APP_URL}/api/webhooks/clerk`;

/** Gives the server the instance and signing secret that `signedEvent` uses. */
export function acceptSignedEvents(): void {
  Object.assign(testEnv, {
    CLERK_INSTANCE_ID: instance,
    CLERK_WEBHOOK_SIGNING_SECRET: `whsec_${key.toString("base64")}`,
  });
}

/** What differs from a fresh, correctly signed delivery; `age` is the signature's age in seconds. */
type Delivery = {
  instance?: string;
  age?: number;
  tamper?: boolean;
  timestamp?: number | undefined;
  url?: string;
};

/** A webhook request signed the way Clerk signs it. */
export function signedEvent(
  type: string,
  data: unknown,
  { age = 0, tamper = false, ...delivery }: Delivery = {},
): Request<unknown, CfProperties> {
  const text = JSON.stringify({
    type,
    data,
    timestamp: delivery.timestamp ?? Date.now(),
    instance_id: delivery.instance ?? instance,
  });
  const id = `msg_${crypto.randomUUID()}`;
  const sent = String(Math.floor(Date.now() / 1000) - age);
  const signature = createHmac("sha256", key).update([id, sent, text].join(".")).digest("base64");
  return new Request(delivery.url ?? WEBHOOK_URL, {
    method: "POST",
    body: tamper ? `${text} ` : text,
    headers: {
      "svix-id": id,
      "svix-timestamp": sent,
      "svix-signature": `v1,${signature}`,
      "content-type": "application/json",
    },
  });
}

/** Delivers one event, sent at `timestamp`, and expects the server to accept it. */
export async function deliverEvent(type: string, data: unknown, timestamp?: number): Promise<void> {
  const response = await clerkEvent(signedEvent(type, data, { timestamp }));
  expect(response.status).toBe(200);
}
