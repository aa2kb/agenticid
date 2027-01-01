import type { ItemContext } from "../items/context";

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
  const bytes = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)),
  );
  return Array.from(bytes.slice(0, 8), (b) => b.toString(16).padStart(2, "0")).join("");
}
