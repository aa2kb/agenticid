import type { TokenRow } from "./model";

export type GitToken = {
  id: string;
  scope: "read" | "write";
  prefix: string;
  status: "active" | "expired" | "revoked";
  createdAt: number;
  expiresAt: number;
  lastUsedAt: number | null;
  revokedAt: number | null;
};

function statusOf(token: TokenRow): GitToken["status"] {
  if (token.revokedAt) return "revoked";
  return token.expiresAt.getTime() <= Date.now() ? "expired" : "active";
}

/** What its owner sees of a token. Never the secret, or what is stored of it. */
export const shownToken = (token: TokenRow): GitToken => ({
  id: token.id,
  scope: token.scope,
  prefix: token.prefix,
  status: statusOf(token),
  createdAt: token.createdAt.getTime(),
  expiresAt: token.expiresAt.getTime(),
  lastUsedAt: token.lastUsedAt?.getTime() ?? null,
  revokedAt: token.revokedAt?.getTime() ?? null,
});
