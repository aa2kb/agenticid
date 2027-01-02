/** Console and public API use the same transaction. Only explicit role edits affect existing keys. */
import { apiKeys } from "@schema";
import { and, eq } from "void/db";
import type { SQLWrapper } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import type { Author } from "../agents/audit-entry";
import { ApiProblemError } from "../api/problem";
import { newId } from "../ids";
import type { Actor } from "./actor";
import { hashKey } from "./hash-key";
import { newKeySecret } from "./new-key-secret";
import { roleChange } from "./role-change";
import type { KeyTarget } from "./role-change";
import { scopesFor } from "./scopes";
import { shownPrefix } from "./shown-prefix";
import { toKeyInfo } from "./to-key-info";
import type { ApiKeyInfo } from "./to-key-info";

export type IssuedKey = { key: string; apiKey: ApiKeyInfo };
export type KeyOptions = { name?: string | undefined; role?: KeyTarget["role"] | undefined };

/** Ends the key that is replaced, in the same transaction as its successor. */
const replaced = (author: Author, keyId: string, at: Date): SQLWrapper[] => [
  db
    .update(apiKeys)
    .set({ revokedAt: at })
    .where(and(eq(apiKeys.workspaceId, author.workspaceId), eq(apiKeys.id, keyId))),
  auditEntry(author, "api_key.revoked", "api_key", keyId, at),
];

/** Writes a new key of an active agent and returns it, the only time it can be read. With `rotation` it replaces that caller's key and keeps its scopes. */
export async function mintKey(
  author: Author,
  target: KeyTarget,
  { name, role, rotation }: KeyOptions & { rotation?: Actor },
): Promise<IssuedKey> {
  if (target.status !== "active") {
    throw new ApiProblemError(409, "agent_not_active", "Keys are issued for active agents only");
  }
  const key = newKeySecret();
  const at = new Date();
  const row = {
    id: newId("key"),
    workspaceId: author.workspaceId,
    agentId: target.id,
    name: name ?? "",
    hash: await hashKey(key),
    prefix: shownPrefix(key),
    scopes: (rotation?.scopes ?? scopesFor("")).join(" "),
    createdAt: at,
    lastUsedAt: null,
    revokedAt: null,
  };
  await atomic([
    db.insert(apiKeys).values(row),
    auditEntry(author, rotation ? "api_key.rotated" : "api_key.issued", "api_key", row.id, at),
    ...(role && role !== target.role ? roleChange(author, target, { role, at }) : []),
    ...(rotation ? replaced(author, rotation.keyId, at) : []),
  ]);
  return { key, apiKey: toKeyInfo(row) };
}
