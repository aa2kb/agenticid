import { repoTokens } from "@schema";
import { and, eq, isNull } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { eventInsert } from "./events";
import type { TokenRow, Who } from "./model";

/**
 * Turns off a token that no longer matches its owner's access (the triggers do this for changes made in the database). With
 * `account`, every token of that person.
 */
export async function disableToken(
  who: Who,
  token: TokenRow,
  reach: "token" | "account",
): Promise<void> {
  if (readOnly()) return;
  const affected =
    reach === "account" && who.type === "user"
      ? and(eq(repoTokens.ownerType, "user"), eq(repoTokens.ownerId, who.id))
      : eq(repoTokens.id, token.id);
  const event = {
    repoId: token.repoId,
    action: "repo.token_disabled",
    subject: { type: who.type, id: who.id },
    detail: token.scope,
  } as const;
  const now = new Date();
  await atomic([
    db
      .update(repoTokens)
      .set({ revokedAt: now })
      .where(and(affected, isNull(repoTokens.revokedAt))),
    eventInsert(who, event, now),
  ]);
}
