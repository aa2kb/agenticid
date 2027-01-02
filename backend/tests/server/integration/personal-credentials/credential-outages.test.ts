import "./setup";
import { repoTokens } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";

import { identity } from "./clerk-identity";
import { clerkRefusal } from "./clerk-refusal";
import { repoOwner } from "./repo-owner";

describe("credential outages and identity checks", () => {
  it("keeps verified access during a Clerk outage but still checks local revocation", async () => {
    const { clone, token } = await repoOwner();
    expect(await clone()).toBe(200);
    identity.account.mockRejectedValue(clerkRefusal(503));
    identity.memberships.mockRejectedValue(new TypeError("fetch failed"));
    expect(await clone()).toBe(200);
    const transport = clerkRefusal(0, { code: "unexpected_error", message: "fetch failed" });
    Reflect.deleteProperty(transport, "status");
    identity.account.mockRejectedValue(transport);
    expect(await clone()).toBe(200);
    await db
      .update(repoTokens)
      .set({ revokedAt: new Date() })
      .where(eq(repoTokens.id, token.token.id));
    expect(await clone()).toBe(401);
  });

  it("honors explicit denials during a partial outage and retries unexpected errors", async () => {
    const { clone } = await repoOwner();
    identity.account.mockRejectedValue(clerkRefusal(403));
    expect(await clone()).toBe(503);
    identity.account.mockRejectedValue(new TypeError("fetch failed"));
    identity.memberships.mockResolvedValue({ data: [] });
    expect(await clone()).toBe(401);
  });
});
