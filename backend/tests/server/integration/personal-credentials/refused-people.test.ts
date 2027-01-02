import "./setup";
import { repos, repoTokens, users } from "@schema";
import { beforeAll, describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { identity } from "./clerk-identity";
import { clerkRefusal } from "./clerk-refusal";
import { repoOwner } from "./repo-owner";

describe("personal credentials", () => {
  let worlds: Record<"deleted" | "banned", World>;

  beforeAll(async () => {
    worlds = { deleted: await seedWorld(), banned: await seedWorld() };
  });

  it.each(["deleted", "banned"] as const)(
    "refuses Git access for a %s person even with lingering organization membership",
    async (state) => {
      const { clone, mint, claims, userId, id, upstream } = await repoOwner(worlds[state]);
      const second = await mint();
      expect(await clone()).toBe(200);
      if (state === "deleted") {
        identity.account.mockRejectedValue(
          clerkRefusal(404, { code: "resource_not_found", message: "No such user" }),
        );
      } else identity.account.mockResolvedValue({ id: claims.clerkUserId, banned: true });
      expect(await clone()).toBe(401);
      identity.account.mockResolvedValue({ id: claims.clerkUserId, banned: false });
      expect(await clone()).toBe(401);
      expect(await clone(second.secret)).toBe(401);
      expect(upstream).toHaveBeenCalledTimes(1);
      expect(await db.select().from(users).where(eq(users.id, userId))).toHaveLength(1);
      expect(await db.select().from(repos).where(eq(repos.id, id))).toHaveLength(1);
      const rows = await db.select().from(repoTokens).where(eq(repoTokens.ownerId, userId));
      expect(rows).toHaveLength(2);
      expect(rows.every((row) => row.revokedAt instanceof Date)).toBe(true);
    },
  );
});
