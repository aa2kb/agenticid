import { repoTokens } from "@schema";
import { and, eq, isNull } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { notFound } from "../api/not-found";
import { changeRecord } from "./change-record";
import type { Who } from "./model";
import { openRepo } from "./open-repo";
import { ownTokens } from "./own-tokens";

/** Turns off one of the caller's own tokens, at once and for good. Doing it again changes nothing. */
export async function revokeToken(
  who: Who,
  repoId: string,
  tokenId: string,
): Promise<{ id: string; revoked: true }> {
  const { repo } = await openRepo(who, repoId);
  const [token] = await db
    .select()
    .from(repoTokens)
    .where(and(ownTokens(who, repo.id), eq(repoTokens.id, tokenId)))
    .limit(1);
  if (!token) throw notFound();
  if (token.revokedAt) return { id: token.id, revoked: true };
  const subject = { type: who.type, id: who.id };
  const event = {
    repoId: repo.id,
    action: "repo.token_revoked",
    subject,
    detail: token.scope,
  } as const;
  const now = new Date();
  await atomic([
    db
      .update(repoTokens)
      .set({ revokedAt: now })
      .where(and(eq(repoTokens.id, token.id), isNull(repoTokens.revokedAt))),
    ...changeRecord(who, event, now),
  ]);
  return { id: token.id, revoked: true };
}
