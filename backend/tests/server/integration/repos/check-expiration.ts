import { auditLog, repoTokens, repoEvents } from "@schema";
import { expect } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import type { World } from "../../../support/teams-world";
import { api as send } from "../../../support/teams-world";
import { gitAccess } from "./git-access";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { wire } = gitAccess;
const { api, issue } = repoClient;
const tokens = z.object({ tokens: z.tuple([z.record(z.string(), z.unknown())]).rest(z.unknown()) });

/** Check expiration and revocation and ensure stored records omit token values. */
export async function checkExpiration({
  our,
  repo,
  owner,
}: {
  our: World;
  repo: Repository;
  owner: string;
}): Promise<void> {
  expect(
    (
      await send(our.ann, "POST", `/v1/repos/${repo.id}/tokens`, {
        scope: "read",
        expiresIn: 59,
      })
    ).status,
  ).toBe(400);
  const made = await issue(our.ann, repo.id, "read");
  expect((await wire(repo, made.secret)).fetch).toBe(200);
  await db
    .update(repoTokens)
    .set({ expiresAt: new Date(Date.now() - 1000) })
    .where(eq(repoTokens.id, made.token.id));
  expect((await wire(repo, made.secret)).fetch).toBe(401);
  expect(
    tokens.parse((await api(our.ann, "GET", `/v1/repos/${repo.id}/tokens`)).data).tokens[0],
  ).toMatchObject({
    id: made.token.id,
    status: "expired",
  });

  const next = await issue(our.ann, repo.id, "read");
  expect(
    (await api(our.bob, "DELETE", `/v1/repos/${repo.id}/tokens/${next.token.id}`)).status,
  ).toBe(404);
  expect((await api(our.ann, "DELETE", `/v1/repos/${repo.id}/tokens/${next.token.id}`)).ok).toBe(
    true,
  );
  expect((await wire(repo, next.secret)).fetch).toBe(401);

  const stored = JSON.stringify([
    await db.select().from(repoTokens),
    await db.select().from(repoEvents),
    await db.select().from(auditLog),
  ]);
  for (const secret of [owner, made.secret, next.secret]) expect(stored).not.toContain(secret);
}
