import { agentAuthor } from "../agents/agent-author";
import { getAgent } from "../agents/get-agent";
import { ApiProblemError } from "../api/problem";
import type { Actor } from "./actor";
import { findKey } from "./find-key";
import { mintKey } from "./mint-key";
import type { IssuedKey, KeyOptions } from "./mint-key";
import { requireAdmin } from "./require-admin";
import type { KeyTarget } from "./role-change";

const noLongerValid = (): ApiProblemError =>
  new ApiProblemError(401, "unauthorized", "A valid API key is required");

/** Replaces the calling key. A key that was revoked before or meanwhile gets no successor. */
async function rotateKey(actor: Actor, target: KeyTarget, options: KeyOptions): Promise<IssuedKey> {
  const old = await findKey(actor, actor.keyId);
  if (old.revokedAt) throw noLongerValid();
  const name = options.name ?? old.name;
  try {
    return await mintKey(agentAuthor(actor), target, { ...options, name, rotation: actor });
  } catch (error) {
    const current = await findKey(actor, actor.keyId);
    if (current.revokedAt) throw noLongerValid();
    throw error;
  }
}

/** A bodyless self POST preserves the original rotate operation. A named key is always additional. */
export async function issueKey(
  actor: Actor,
  agentId: string,
  options: KeyOptions = {},
): Promise<IssuedKey> {
  requireAdmin(actor);
  const target = await getAgent(actor, agentId);
  return actor.agentId === agentId && !options.name
    ? rotateKey(actor, target, options)
    : mintKey(agentAuthor(actor), target, options);
}
