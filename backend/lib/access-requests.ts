/** The waiting list (docs/access-requests.md): anyone can ask for access; one row per email. */
import { accessRequests } from "@schema";
import { count, gt } from "void/db";

import { accessRequestInput } from "@/lib/access-request";
import { db } from "@/server/database";

import { apiError } from "./errors";
import type { ApiError } from "./errors";
import { newId } from "./ids";

/** New people per hour, in total. A public form needs a ceiling; real demand is far below it. */
export const HOURLY_CEILING = 200;
const HOUR_MS = 60 * 60 * 1000;

export type AccessRequestResult =
  | { status: 201; body: { ok: true } }
  | { status: 400 | 429; body: ApiError };

/** Puts someone on the waiting list, or refuses a wrong form (400) and more people than one hour allows (429). */
export async function requestAccess(body: unknown, now = new Date()): Promise<AccessRequestResult> {
  const parsed = accessRequestInput.safeParse(body);
  if (!parsed.success) {
    return {
      status: 400,
      body: apiError("invalid_request", parsed.error.issues[0]?.message ?? "Check the form"),
    };
  }
  const input = parsed.data;

  const [recent] = await db
    .select({ n: count() })
    .from(accessRequests)
    .where(gt(accessRequests.createdAt, new Date(now.getTime() - HOUR_MS)));
  if ((recent?.n ?? 0) >= HOURLY_CEILING) {
    return {
      status: 429,
      body: apiError("rate_limited", "Too many requests right now. Try again later."),
    };
  }

  // Asking again updates the same row, and the answer is the same, so the form never reveals who is on the list.
  await db
    .insert(accessRequests)
    .values({ id: newId("ar"), ...input, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: accessRequests.email,
      set: { name: input.name, company: input.company, note: input.note, updatedAt: now },
    });
  return { status: 201, body: { ok: true } };
}
