import { users } from "@schema";
import type { User } from "@schema";
import { and, eq, isNull } from "void/db";

import type { DirectoryTx } from "./directory-write";
import { revokeRepoTokens } from "./revoke-repo-tokens";

const ID_LENGTH = 16;

/** What a session says about its user. */
export type Profile = Pick<User, "firstName" | "lastName" | "email"> & { clerkUserId: string };

/** What Clerk itself says about a user, and since when. */
export type ClerkProfile = Profile & {
  banned: boolean;
  locked: boolean;
  clerkUpdatedAt: Date;
  verified: boolean;
};

type UserFields = Omit<typeof users.$inferInsert, "id" | "createdAt">;

/** Whether the saved user stays as it is: deleted, or at least as new as the change. */
function isSettled(saved: User, remote: ClerkProfile | null): boolean {
  if (saved.deletedAt) return true;
  if (!saved.clerkUpdatedAt) return false;
  return !remote || saved.clerkUpdatedAt >= remote.clerkUpdatedAt;
}

/** The live user with this email, when nobody claimed it yet and Clerk does not call the email unverified. */
function unclaimed(holder: User | undefined, remote: ClerkProfile | null): User | undefined {
  if (!holder || holder.clerkUserId) return undefined;
  return !remote || remote.verified ? holder : undefined;
}

/** What Clerk says, or null for what a session says. */
const remoteOf = (input: Profile | ClerkProfile): ClerkProfile | null =>
  "clerkUpdatedAt" in input ? input : null;

/** Whether the email belongs to a live user other than the one to save. */
const isTaken = (holder: User | undefined, row: User | undefined): boolean =>
  holder !== undefined && holder.id !== row?.id;

function clerkFields({ banned, locked, clerkUpdatedAt }: ClerkProfile): Partial<UserFields> {
  const fields = { banned, locked, clerkUpdatedAt };
  return banned ? { ...fields, invalidBefore: clerkUpdatedAt } : fields;
}

/** What to save. A session's names may be missing, and its email may belong to somebody else: the saved ones stay. */
function fieldsOf(
  input: Profile | ClerkProfile,
  row: User | undefined,
  holder: User | undefined,
): UserFields {
  const { clerkUserId, email, firstName, lastName } = input;
  const remote = remoteOf(input);
  const fields = { clerkUserId, email, firstName, lastName, updatedAt: new Date() };
  if (remote) return { ...fields, ...clerkFields(remote) };
  if (!row) return fields;
  return {
    ...fields,
    email: isTaken(holder, row) ? row.email : email,
    firstName: firstName === "" ? row.firstName : firstName,
    lastName: lastName === "" ? row.lastName : lastName,
  };
}

const newUserId = (): string => `us_${crypto.randomUUID().replaceAll("-", "").slice(0, ID_LENGTH)}`;

async function saveUser(tx: DirectoryTx, row: User | undefined, fields: UserFields): Promise<User> {
  const [saved] = row
    ? await tx.update(users).set(fields).where(eq(users.id, row.id)).returning()
    : await tx
        .insert(users)
        .values({ ...fields, id: newUserId(), createdAt: fields.updatedAt })
        .returning();
  if (!saved) throw new Error("The user was not saved");
  return saved;
}

/** Session claims have no authoritative update time. Never roll a synchronized profile back from a JWT. */
export async function putUser(
  tx: DirectoryTx,
  input: Profile | ClerkProfile,
): Promise<User | undefined> {
  const { clerkUserId, email } = input;
  const [current] = await tx.select().from(users).where(eq(users.clerkUserId, clerkUserId));
  const remote = remoteOf(input);
  if (current && isSettled(current, remote)) return current;
  const [holder] = await tx
    .select()
    .from(users)
    .where(and(eq(users.email, email), isNull(users.deletedAt)));
  const row = current ?? unclaimed(holder, remote);
  const taken = isTaken(holder, row);
  // A conflicting linked email is retried by Clerk after the previous identity's deletion, never transferred.
  if (taken && remote) throw new Error("Primary email still linked");
  if (taken && !row) return undefined;
  const saved = await saveUser(tx, row, fieldsOf(input, row, holder));
  if (saved.banned) await revokeRepoTokens(tx, saved.updatedAt, { userId: saved.id });
  return saved;
}
