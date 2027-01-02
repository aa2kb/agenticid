import { verifyWebhook } from "@clerk/backend/webhooks";
import { env } from "void/env";
import { logger } from "void/log";

import { APP_URL } from "@/lib/brand";

import { currentProfile } from "./clerk-source";
import { deleteUser } from "./directory/delete-user";
import { directoryWrite } from "./directory/directory-write";
import { findUser } from "./directory/find-user";
import { markSync } from "./directory/mark-sync";
import { putMember } from "./directory/put-member";
import { putOrg } from "./directory/put-org";
import { putUser } from "./directory/put-user";
import { errorKind } from "./error-kind";
import { logFailure } from "./log-failure";

type Event = Awaited<ReturnType<typeof verifyWebhook>>;
const limit = 256 * 1024;
const validDate = (n: number): Date => {
  if (!Number.isSafeInteger(n) || n <= 0 || n > 8_640_000_000_000_000) {
    throw new Error("Missing event time");
  }
  return new Date(n);
};

async function apply(event: Event): Promise<"absent" | "ignored" | "ok"> {
  const id = event.data?.id;
  const deleted = event.type.endsWith(".deleted");
  const at = validDate(event.timestamp);
  if (!id) throw new Error("Missing identity");
  // Fetch a first observation before opening a transaction. Never provision a person from a test event.
  const unknown =
    (event.type === "user.created" || event.type === "user.updated") && !(await findUser(id));
  const fresh = unknown ? await currentProfile(id) : undefined;
  return directoryWrite(async (tx) => {
    switch (event.type) {
      case "user.deleted": {
        await deleteUser(tx, id, at);
        break;
      }
      case "user.created":
      case "user.updated": {
        if (fresh === null) break;
        if (fresh) {
          await putUser(tx, fresh);
          break;
        }
        const data = event.data;
        const primary = data.email_addresses.find((e) => e.id === data.primary_email_address_id);
        if (
          !primary?.email_address ||
          typeof data.banned !== "boolean" ||
          typeof data.locked !== "boolean"
        ) {
          throw new Error("Incomplete profile");
        }
        await putUser(tx, {
          clerkUserId: id,
          email: primary.email_address.trim().toLowerCase(),
          verified: primary.verification?.status === "verified",
          firstName: data.first_name ?? "",
          lastName: data.last_name ?? "",
          banned: data.banned,
          locked: data.locked,
          clerkUpdatedAt: validDate(data.updated_at),
        });
        break;
      }
      case "organization.created":
      case "organization.updated": {
        await putOrg(tx, {
          id,
          name: event.data.name,
          clerkUpdatedAt: validDate(event.data.updated_at),
          deletedAt: null,
        });
        break;
      }
      case "organization.deleted": {
        await putOrg(tx, { id, name: "", clerkUpdatedAt: at, deletedAt: at });
        break;
      }
      case "organizationMembership.created":
      case "organizationMembership.updated":
      case "organizationMembership.deleted": {
        const m = event.data;
        if (!m.public_user_data?.user_id || !m.organization.id || !m.role) {
          throw new Error("Incomplete membership");
        }
        await putMember(tx, {
          id,
          orgId: m.organization.id,
          clerkUserId: m.public_user_data.user_id,
          role: m.role,
          clerkUpdatedAt: deleted ? at : validDate(m.updated_at),
          deletedAt: deleted ? at : null,
        });
        break;
      }
      default: {
        return "ignored";
      }
    }
    await markSync(tx, event.instance_id, "receivedAt");
    return fresh === null ? "absent" : "ok";
  });
}

async function bounded(request: Request): Promise<Request<unknown, CfProperties> | null> {
  if (!request.body || Number(request.headers.get("content-length")) > limit) return null;
  const reader = request.body.getReader();
  const bytes = new Uint8Array(limit);
  let size = 0;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    if (size + value.length > limit) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, size);
    size += value.length;
  }
  new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size));
  return new Request(request.url, {
    headers: request.headers,
    method: "POST",
    body: bytes.subarray(0, size),
  });
}

export async function clerkEvent(request: Request): Promise<Response> {
  const respond = (status: number): Response =>
    new Response(null, { status, headers: { "Cache-Control": "no-store" } });
  if (new URL(request.url).origin !== APP_URL || request.method !== "POST") return respond(400);
  const secret = env.CLERK_WEBHOOK_SIGNING_SECRET;
  if (!secret || !env.CLERK_INSTANCE_ID) return respond(503);
  const id = request.headers.get("svix-id") ?? "";
  let event: Event;
  try {
    if (!/^[a-zA-Z0-9_-]{1,128}$/.test(id)) return respond(400);
    const raw = await bounded(request);
    if (!raw) return respond(400);
    event = await verifyWebhook(raw, { signingSecret: secret });
    if (event.instance_id !== env.CLERK_INSTANCE_ID) return respond(400);
  } catch (error) {
    logFailure("A Clerk event was refused")(error);
    return respond(400);
  }
  const type = /^[a-zA-Z]+\.(created|updated|deleted)$/.test(event.type) ? event.type : "other";
  try {
    const result = await apply(event);
    const response = respond(200);
    if (result === "absent") {
      // Confirm the postcondition after commit. Only a verified sender can receive this receipt.
      if (!event.data.id || (await findUser(event.data.id))) {
        throw new Error("Retry concurrent identity change");
      }
      response.headers.set("X-Directory-Result", "absent");
    }
    console.info("Clerk event", type, id, result);
    return response;
  } catch (error) {
    logger.warn("Clerk event will retry", { type, id, error: errorKind(error) });
    return respond(503);
  }
}
