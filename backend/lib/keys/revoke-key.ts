import { agentAuthor } from "../agents/agent-author";
import type { Actor } from "./actor";
import { endKey } from "./end-key";
import { findKey } from "./find-key";
import { requireAdmin } from "./require-admin";
import type { ApiKeyInfo } from "./to-key-info";

/** An Admin agent ends a key of its workspace. */
export async function revokeKey(actor: Actor, keyId: string): Promise<ApiKeyInfo> {
  requireAdmin(actor);
  return endKey(agentAuthor(actor), await findKey(actor, keyId));
}
