import { isClerkAPIResponseError } from "@clerk/backend/errors";
/**
 * Git over HTTPS (smart HTTP) at /git/<repo id>/<name>.git. Every request is checked against the token and against what
 * its owner may do at this moment, then streamed to Artifacts with a 60 second token minted here: the caller never sees
 * an Artifacts URL or token. A missing, unknown, expired or revoked token is 401; what the caller may not see is 404;
 * pushing without Write is 403.
 */
import { agents, repoTokens, repos, users, workspaces } from "@schema";
import { and, eq, isNull } from "void/db";

import { readOnly } from "@/server/cutover";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { ApiProblem } from "../api/problem";
import { accountEnabled, organizationIdsOf } from "../clerk-orgs";
import { decodeBase64 } from "../decode-base64";
import { directoryReady, membership } from "../directory";
import { hashKey } from "../keys/secret";
import { atLeast, rolesFor } from "./access";
import type { Who } from "./access";
import { withRepo } from "./backend";
import { eventInsert } from "./events";
import { GIT_TOKEN_PREFIX } from "./tokens";

/** "Last used" is written at most this often. */
const USE_RESOLUTION_MS = 60_000;
const SERVICES = ["git-upload-pack", "git-receive-pack"] as const;
type Service = (typeof SERVICES)[number];
const PATH =
  /^\/git\/(rp_[A-Za-z0-9]+)\/[^/]+\.git\/(info\/refs|git-upload-pack|git-receive-pack)$/;

const refuse = (status: number, message: string, headers: Record<string, string> = {}): Response =>
  new Response(`${message}\n`, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
const unauthorized = (): Response =>
  refuse(401, "AgenticID: send a valid Git token for this repository as the password", {
    "www-authenticate": 'Basic realm="AgenticID Git"',
  });
const notFound = (): Response => refuse(404, "AgenticID: repository not found");

/** The password of Basic authentication (any user name), or a Bearer token. */
export function tokenFrom(authorization: string | null): string | null {
  const [scheme, value] = (authorization ?? "").trim().split(/\s+/, 2);
  if (!scheme || !value) return null;
  if (scheme.toLowerCase() === "bearer") return value;
  if (scheme.toLowerCase() !== "basic") return null;
  const decoded = decodeBase64(value) ?? "";
  const colon = decoded.indexOf(":");
  return colon === -1 ? null : decoded.slice(colon + 1) || null;
}

type TokenRow = typeof repoTokens.$inferSelect;

/** Turns off a token that no longer matches its owner's access (the triggers do this for changes made in the database). */
async function disable(who: Who, token: TokenRow, account = false): Promise<void> {
  if (readOnly()) return;
  const subject =
    account && who.type === "user"
      ? and(eq(repoTokens.ownerType, "user"), eq(repoTokens.ownerId, who.id))
      : eq(repoTokens.id, token.id);
  const now = new Date();
  await atomic([
    db
      .update(repoTokens)
      .set({ revokedAt: now })
      .where(and(subject, isNull(repoTokens.revokedAt))),
    eventInsert(
      who,
      {
        repoId: token.repoId,
        action: "repo.token_disabled",
        subjectType: who.type,
        subjectId: who.id,
        detail: token.scope,
      },
      now,
    ),
  ]);
}

function unavailable(error: unknown): boolean {
  if (isClerkAPIResponseError(error)) {
    // An SDK transport failure can carry an unexpected_error with no HTTP response.
    return (
      [0, 408, 429].includes(error.status) ||
      error.status >= 500 ||
      (error.status == null && error.errors.some((e) => e.code === "unexpected_error"))
    );
  }
  return (
    error instanceof Error &&
    (["AbortError", "TimeoutError"].includes(error.name) ||
      /fetch failed|network error|connection (?:failed|reset)|ECONNRESET|ETIMEDOUT/i.test(
        error.message,
      ))
  );
}

/** A confirmed account rejection applies to every personal token, across repositories. */
async function ownerStatus(who: Who): Promise<"active" | "inactive" | "account"> {
  const [workspace] = await db
    .select({ status: workspaces.status, orgId: workspaces.clerkOrgId })
    .from(workspaces)
    .where(eq(workspaces.id, who.workspaceId))
    .limit(1);
  if (!workspace || workspace.status !== "active") return "inactive";
  if (who.type === "agent") {
    const [agent] = await db
      .select({ status: agents.status })
      .from(agents)
      .where(and(eq(agents.workspaceId, who.workspaceId), eq(agents.id, who.id)))
      .limit(1);
    return agent?.status === "active" ? "active" : "inactive";
  }
  const [user] = await db
    .select({ clerkUserId: users.clerkUserId, banned: users.banned, deleted: users.deletedAt })
    .from(users)
    .where(eq(users.id, who.id))
    .limit(1);
  if (!user?.clerkUserId || !workspace.orgId) return "inactive";
  if (user.banned || user.deleted) return "account";
  if (await directoryReady()) {
    return (await membership(user.clerkUserId, workspace.orgId)) ? "active" : "inactive";
  }
  const [account, roster] = await Promise.allSettled([
    accountEnabled(user.clerkUserId),
    organizationIdsOf(user.clerkUserId),
  ]);
  if (
    account.status === "fulfilled"
      ? !account.value
      : isClerkAPIResponseError(account.reason) && account.reason.status === 404
  ) {
    return "account";
  }
  if (
    roster.status === "fulfilled"
      ? !roster.value.includes(workspace.orgId)
      : isClerkAPIResponseError(roster.reason) && roster.reason.status === 404
  ) {
    return "inactive";
  }
  for (const result of [account, roster]) {
    if (result.status === "rejected" && !unavailable(result.reason)) {
      throw new ApiProblem(
        503,
        "members_unavailable",
        "Membership cannot be checked right now. Try again in a moment",
      );
    }
  }
  // Only an existing token issued in a verified organization session can get here. On a transient outage,
  // retain that decision, still enforcing revocation, expiry, workspace and current repository grants.
  // Retry both checks on the very next Git request. Never store a positive result from an outage.
  return "active";
}

/** The live check of one Git request: a response to refuse with, or null to let it through. */
async function authorize(
  secret: string,
  repoId: string,
  service: Service,
): Promise<Response | null> {
  if (!secret.startsWith(GIT_TOKEN_PREFIX)) return unauthorized();
  const [token] = await db
    .select()
    .from(repoTokens)
    .where(eq(repoTokens.hash, await hashKey(secret)))
    .limit(1);
  if (!token || token.revokedAt || token.expiresAt.getTime() <= Date.now()) return unauthorized();
  if (token.repoId !== repoId) return notFound();
  const who: Who = { workspaceId: token.workspaceId, type: token.ownerType, id: token.ownerId };
  const status = await ownerStatus(who);
  if (status !== "active") {
    await disable(who, token, status === "account");
    return unauthorized();
  }
  const [repo] = await db
    .select()
    .from(repos)
    .where(and(eq(repos.workspaceId, who.workspaceId), eq(repos.id, repoId)))
    .limit(1);
  const role = repo && (await rolesFor(who, [repo])).get(repo.id);
  if (!role || (token.scope === "write" && !atLeast(role, "write"))) {
    await disable(who, token);
    return role ? unauthorized() : notFound();
  }
  // A concurrent ban or identity relink can revoke the token while the remote checks are in flight.
  if (
    who.type === "user" &&
    (
      await db
        .select({ id: repoTokens.id })
        .from(repoTokens)
        .where(and(eq(repoTokens.id, token.id), isNull(repoTokens.revokedAt)))
        .limit(1)
    ).length === 0
  ) {
    return unauthorized();
  }
  if (service === "git-receive-pack" && token.scope !== "write") {
    return refuse(
      403,
      "AgenticID: this token is read only. Pushing needs a write token and Write access",
    );
  }
  if (
    !readOnly() &&
    (!token.lastUsedAt || Date.now() - token.lastUsedAt.getTime() > USE_RESOLUTION_MS)
  ) {
    await db.update(repoTokens).set({ lastUsedAt: new Date() }).where(eq(repoTokens.id, token.id));
  }
  return null;
}

const FORWARDED = ["accept", "content-type", "content-encoding", "git-protocol", "user-agent"];

async function proxy(
  request: Request,
  repoId: string,
  endpoint: string,
  service: Service,
): Promise<Response> {
  const upstream = await withRepo(repoId, async (handle) => {
    const [{ remote }, { plaintext }] = await Promise.all([
      handle.info(),
      handle.createToken(service === "git-receive-pack" ? "write" : "read", 60),
    ]);
    return { remote, plaintext };
  });
  const headers = new Headers({ authorization: `Bearer ${upstream.plaintext}` });
  for (const name of FORWARDED) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  const post = request.method === "POST";
  const answer = await fetch(
    `${upstream.remote}/${endpoint}${endpoint === "info/refs" ? `?service=${service}` : ""}`,
    {
      method: request.method,
      headers,
      // Streamed, never buffered; `duplex` is what Node needs for a streamed body.
      ...(post ? ({ body: request.body, duplex: "half" } as RequestInit) : {}),
    },
  );
  if (!answer.ok) {
    console.error(`Git storage answered ${answer.status} for ${service}`);
    await answer.body?.cancel();
    return answer.status === 413
      ? refuse(413, "AgenticID: this push is larger than the storage accepts")
      : refuse(502, "AgenticID: Git storage refused the request. Try again in a moment");
  }
  if (post && service === "git-receive-pack") {
    await db.update(repos).set({ updatedAt: new Date() }).where(eq(repos.id, repoId));
  }
  return new Response(answer.body, {
    status: 200,
    headers: {
      "content-type": answer.headers.get("content-type") ?? "application/octet-stream",
      "cache-control": "no-store",
    },
  });
}

export async function gitResponse(request: Request): Promise<Response> {
  const url = new URL(request.url);
  const match = PATH.exec(url.pathname);
  if (!match) return notFound();
  const repoId = match[1]!;
  const endpoint = match[2]!;
  const advertisement = endpoint === "info/refs";
  const service = (advertisement ? url.searchParams.get("service") : endpoint) as Service | null;
  if (!service || !SERVICES.includes(service)) {
    return refuse(403, "AgenticID: use Git's smart HTTP protocol");
  }
  if (request.method !== (advertisement ? "GET" : "POST")) {
    return refuse(405, "AgenticID: method not allowed", { allow: advertisement ? "GET" : "POST" });
  }
  const secret = tokenFrom(request.headers.get("authorization"));
  if (!secret) return unauthorized();
  try {
    return (
      (await authorize(secret, repoId, service)) ??
      (await proxy(request, repoId, endpoint, service))
    );
  } catch (error) {
    if (error instanceof ApiProblem) return refuse(error.status, `AgenticID: ${error.message}`);
    console.error(error);
    return refuse(500, "AgenticID: something went wrong");
  }
}
