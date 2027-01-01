import type { ItemContext } from "../items/context";
import { digest } from "./digest";

const PRINT_BYTES = 8;

/** Names one search by one asker, so that a cursor cannot be used for another one. */
export async function fingerprint(
  ctx: ItemContext,
  scope: { value: string },
  query: string,
): Promise<string> {
  const text = [
    ctx.workspaceId,
    ctx.me.type,
    ctx.me.id,
    ctx.agentId ?? "",
    scope.value,
    query.toLowerCase(),
  ].join("\u0000");
  return digest(text, PRINT_BYTES);
}
