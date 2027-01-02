/**
 * Git tokens: repository scoped, read or write, expiring. The secret is returned once by create and only its SHA-256 is
 * stored. A token never does more than its owner may do at the moment it is used (git.ts), and everyone sees and revokes
 * only their own.
 */
import { repoTokens, users } from "@schema";
import { eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";
import { directoryWrite } from "@/server/directory/directory-write";
import { atomic } from "@/server/transaction";

import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import { hashKey } from "../keys/hash-key";
import { atLeast } from "./at-least";
import { changeRecord } from "./change-record";
import { forbidden } from "./forbidden";
import { gitSecret } from "./git-secret";
import type { TokenRow, Who } from "./model";
import { openRepo } from "./open-repo";
import { shownToken } from "./shown-token";
import type { GitToken } from "./shown-token";
import { TOKEN_TTL } from "./token-ttl";

type TokenInput = { scope: TokenRow["scope"]; expiresIn?: number | undefined };

function checkedTtl(seconds: number): number {
  if (Number.isInteger(seconds) && seconds >= TOKEN_TTL.min && seconds <= TOKEN_TTL.max) {
    return seconds;
  }
  throw new ApiProblemError(
    422,
    "invalid_expiry",
    `expiresIn is in seconds, from ${TOKEN_TTL.min} to ${TOKEN_TTL.max} (90 days)`,
  );
}

/** A person's token is written under the directory's lock, so that a ban at the same moment cannot miss it. */
async function savePersonToken(row: TokenRow, record: readonly SQLWrapper[]): Promise<void> {
  await directoryWrite(async (tx) => {
    const [owner] = await tx.select().from(users).where(eq(users.id, row.ownerId));
    if (!owner || owner.deletedAt || owner.banned) throw forbidden("Account unavailable");
    await tx.insert(repoTokens).values(row);
    for (const statement of record) await tx.execute(statement.getSQL());
  });
}

/** Creates a Git token for the caller. This answer is the only place where its secret can be read. */
export async function createToken(
  who: Who,
  repoId: string,
  { scope, expiresIn }: TokenInput,
): Promise<{ token: GitToken; secret: string }> {
  const { repo, role } = await openRepo(who, repoId);
  if (scope === "write" && !atLeast(role, "write")) {
    throw forbidden("A write token needs Write access. You have Read on this repository");
  }
  const ttl = checkedTtl(expiresIn ?? TOKEN_TTL.default);
  const secret = gitSecret.generate();
  const now = new Date();
  const row: TokenRow = {
    id: newId("rt"),
    workspaceId: who.workspaceId,
    repoId: repo.id,
    ownerType: who.type,
    ownerId: who.id,
    scope,
    hash: await hashKey(secret),
    prefix: gitSecret.shown(secret),
    expiresAt: new Date(now.getTime() + ttl * 1000),
    createdAt: now,
    lastUsedAt: null,
    revokedAt: null,
  };
  const subject = { type: who.type, id: who.id };
  const event = { repoId: repo.id, action: "repo.token_created", subject, detail: scope } as const;
  const record = changeRecord(who, event, now);
  if (who.type === "user") await savePersonToken(row, record);
  else await atomic([db.insert(repoTokens).values(row), ...record]);
  return { token: shownToken(row), secret };
}
