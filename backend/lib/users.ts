import type { User } from "@schema";
import { env } from "void/env";

import { currentProfile } from "./clerk-source";
import { readOnly } from "./cutover";
import { directoryWrite } from "./directory/directory-write";
import { findUser } from "./directory/find-user";
import { putUser } from "./directory/put-user";
import type { SessionClaims } from "./session-claims";

export async function userForSession(claims: SessionClaims): Promise<User | null> {
  const row = await findUser(claims.clerkUserId);
  if (row?.deletedAt || row?.banned) return null;
  if (
    row &&
    (row.clerkUpdatedAt ||
      readOnly() ||
      (row.email === claims.email &&
        (!claims.firstName || row.firstName === claims.firstName) &&
        (!claims.lastName || row.lastName === claims.lastName)))
  ) {
    return row;
  }
  if (readOnly()) {
    if (env.CLERK_INSTANCE_ID) return null;
    const at = new Date();
    return {
      id: `pending_${claims.clerkUserId}`,
      clerkUserId: claims.clerkUserId,
      email: claims.email,
      firstName: claims.firstName,
      lastName: claims.lastName,
      createdAt: at,
      updatedAt: at,
      banned: false,
      locked: false,
      clerkUpdatedAt: null,
      deletedAt: null,
      invalidBefore: null,
    };
  }
  // First login can precede the webhook. An already removed account cannot sign in with an unexpired token.
  const input = !row && env.CLERK_INSTANCE_ID ? await currentProfile(claims.clerkUserId) : claims;
  if (!input) return null;
  const user = await directoryWrite((tx) => putUser(tx, input));
  return user && !user.deletedAt && !user.banned ? user : null;
}

export type PublicUser = Pick<User, "id" | "email" | "firstName" | "lastName">;
export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName };
}
