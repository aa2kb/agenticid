import { atomic } from "@/server/transaction";
import { readOnly } from "@/server/cutover";
/**
 * Keeps the users row in step with the Clerk session. Rows are linked by clerk_user_id; on the first
 * sign-in an existing row with the same (Clerk-verified) email is linked instead of creating a new one.
 */
import { repoTokens, users, type User } from "@schema";
import { db } from "@/server/database";
import { and, eq, isNull } from "void/db";
import type { SessionClaims } from "./session-claims";

async function first(rows: Promise<User[]>): Promise<User | undefined> {
  return (await rows)[0];
}

export const findUserByClerkId = (clerkUserId: string) => first(db.select().from(users).where(eq(users.clerkUserId, clerkUserId)).limit(1));
export const findUserByEmail = (email: string) => first(db.select().from(users).where(eq(users.email, email.toLowerCase())).limit(1));

/** Fields of `user` that differ from the claims. Empty names in the token never clear stored names. */
export function changesFromClaims(user: User, claims: SessionClaims, emailTaken: boolean): Partial<User> {
  const changes: Partial<User> = {};
  if (user.clerkUserId !== claims.clerkUserId) changes.clerkUserId = claims.clerkUserId;
  if (user.email !== claims.email && !emailTaken) changes.email = claims.email;
  if (claims.firstName && user.firstName !== claims.firstName) changes.firstName = claims.firstName;
  if (claims.lastName && user.lastName !== claims.lastName) changes.lastName = claims.lastName;
  return changes;
}

async function applyClaims(user: User, claims: SessionClaims): Promise<User> {
  const holder = user.email === claims.email ? undefined : await findUserByEmail(claims.email);
  const changes = changesFromClaims(user, claims, Boolean(holder && holder.id !== user.id));
  if (!Object.keys(changes).length) return user;
  const updated = { ...changes, updatedAt: new Date() };
  const link = db.update(users).set(updated).where(eq(users.id, user.id));
  if (changes.clerkUserId && user.clerkUserId) {
    // A re-registration can keep the person's rows, but must never inherit their old Git credentials.
    await atomic([
      db.update(repoTokens).set({ revokedAt: updated.updatedAt }).where(and(
        eq(repoTokens.ownerType, "user"), eq(repoTokens.ownerId, user.id), isNull(repoTokens.revokedAt))),
      link,
    ]);
  } else await link;
  return { ...user, ...updated };
}

async function createUser(claims: SessionClaims): Promise<User> {
  const t = new Date();
  const id = `us_${crypto.randomUUID().replaceAll("-", "").slice(0, 16)}`;
  await db
    .insert(users)
    .values({ id, clerkUserId: claims.clerkUserId, email: claims.email, firstName: claims.firstName, lastName: claims.lastName, createdAt: t, updatedAt: t })
    .onConflictDoNothing();
  // A parallel first request may have created or linked the row: read whichever exists.
  const user = (await findUserByClerkId(claims.clerkUserId)) ?? (await findUserByEmail(claims.email));
  if (!user) throw new Error("Could not create the user");
  return user;
}

/** The users row of a verified Clerk session: found by Clerk id, else linked by email, else created. */
export async function userForSession(claims: SessionClaims): Promise<User> {
  const existing = (await findUserByClerkId(claims.clerkUserId)) ?? (await findUserByEmail(claims.email));
  if (readOnly()) {
    // Validate sign-in as usual. Wait for writes to reopen before linking or provisioning an identity.
    if (existing?.clerkUserId === claims.clerkUserId) return existing;
    const at = new Date();
    return { id: "pending_" + claims.clerkUserId, clerkUserId: claims.clerkUserId, email: claims.email,
      firstName: claims.firstName, lastName: claims.lastName, createdAt: at, updatedAt: at };
  }
  return existing ? applyClaims(existing, claims) : createUser(claims);
}

/** The public shape of a user (API responses and page props). */
export type PublicUser = Pick<User, "id" | "email" | "firstName" | "lastName">;

export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName };
}
