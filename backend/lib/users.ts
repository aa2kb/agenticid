import type { User } from "@schema";
import { env } from "void/env";

import { currentProfile } from "./clerk/current-profile";
import { readOnly } from "./cutover";
import { directoryWrite } from "./directory/directory-write";
import { findUser } from "./directory/find-user";
import { putUser } from "./directory/put-user";
import type { SessionClaims } from "./session-claims";

const mayEnter = (user: User): boolean => !user.deletedAt && !user.banned;

/** A name the session does not carry changes nothing. */
const sameName = (claimed: string, stored: string): boolean => !claimed || stored === claimed;

const sameProfile = (row: User, claims: SessionClaims): boolean =>
  row.email === claims.email &&
  sameName(claims.firstName, row.firstName) &&
  sameName(claims.lastName, row.lastName);

/** True when the row needs no write: Clerk's events keep it up to date, writes are off, or it already matches. */
const isCurrent = (row: User, claims: SessionClaims): boolean =>
  Boolean(row.clerkUpdatedAt) || readOnly() || sameProfile(row, claims);

/** Someone new while writes are off: known for this request only. */
function pendingUser({ clerkUserId, email, firstName, lastName }: SessionClaims): User {
  const at = new Date();
  return {
    id: `pending_${clerkUserId}`,
    clerkUserId,
    email,
    firstName,
    lastName,
    createdAt: at,
    updatedAt: at,
    banned: false,
    locked: false,
    clerkUpdatedAt: null,
    deletedAt: null,
    invalidBefore: null,
  };
}

async function storeUser(profile: Parameters<typeof putUser>[1]): Promise<User | null> {
  const user = await directoryWrite(async (tx) => putUser(tx, profile));
  return user && mayEnter(user) ? user : null;
}

/** First login can precede the webhook. An already removed account cannot sign in with an unexpired token. */
async function newUser(claims: SessionClaims): Promise<User | null> {
  const profile = env.CLERK_INSTANCE_ID ? await currentProfile(claims.clerkUserId) : claims;
  return profile ? storeUser(profile) : null;
}

/** The row of the person in a session, or null when they may not come in. Stores them on their first visit. */
export async function userForSession(claims: SessionClaims): Promise<User | null> {
  const row = await findUser(claims.clerkUserId);
  if (row) {
    if (!mayEnter(row)) return null;
    return isCurrent(row, claims) ? row : storeUser(claims);
  }
  if (!readOnly()) return newUser(claims);
  return env.CLERK_INSTANCE_ID ? null : pendingUser(claims);
}
