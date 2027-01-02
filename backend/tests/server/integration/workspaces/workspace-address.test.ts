import "./setup";
import { auditLog, mailboxes } from "@schema";
import { afterEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { request } from "../../../support/app";
import { api, cli, seedWorld } from "../../../support/teams-world";
import type { World } from "../../../support/teams-world";
import { textAt } from "../../../support/text-at";
import { ADDRESS, changeAddress } from "./change-address";

/** Refuses a stale or unconfirmed change, then makes the real one; returns when the next is allowed. */
async function renameWorkspace(world: World, old: string): Promise<string> {
  const { boss } = world;
  const first = await cli(boss, "workspace", "address");
  expect(first.data).toMatchObject({ slug: old, nextAllowedAt: null, canEdit: true });
  expect((await cli(boss, "workspace", "rename", "orchard-labs", "--from", old)).code).toBe(
    "usage",
  );
  expect(await changeAddress(world, "stale", "orchard-labs")).toBe(409);
  const unconfirmed = { slug: "orchard-labs", currentSlug: old };
  expect((await api(boss, "PATCH", ADDRESS, unconfirmed)).status).toBe(400);
  const renamed = await cli(boss, "workspace", "rename", "Orchard-Labs", "--from", old, "--yes");
  expect(renamed.data).toMatchObject({ slug: "orchard-labs", canEdit: true });
  return textAt(renamed.data, "nextAllowedAt");
}

/** Refuses a second change, in the API and the CLI, and says when the next one is allowed. */
async function checkCooldown({ boss }: World, nextAllowedAt: string): Promise<void> {
  const retry = await request(ADDRESS, {
    method: "PATCH",
    bearer: boss.key,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ slug: "another-suffix", currentSlug: "orchard-labs", confirm: true }),
  });
  expect(retry.status).toBe(429);
  expect(Number(retry.headers.get("retry-after"))).toBeGreaterThan(86_390);
  expect(await retry.json()).toMatchObject({ nextAllowedAt });
  const words = ["workspace", "rename", "another-suffix", "--from", "orchard-labs", "--yes"];
  expect((await cli(boss, ...words)).code).toBe("address_cooldown");
}

afterEach(() => vi.useRealTimers());

describe("Workspace controls", () => {
  it("changes every mailbox together and keeps the old address unavailable", async () => {
    const world = await seedWorld();
    const other = await seedWorld();
    const old = `${world.suffix}-co`;
    const nextAllowedAt = await renameWorkspace(world, old);
    const mail = await db
      .select()
      .from(mailboxes)
      .where(eq(mailboxes.workspaceId, world.workspaceId));
    expect(mail).toHaveLength(5);
    const suffix = ".orchard-labs@mail.agenticid.cloud";
    expect(mail.every((mailbox) => mailbox.address.endsWith(suffix))).toBe(true);
    const taken = await cli(other.boss, "workspace", "check", old);
    expect(taken.data).toMatchObject({ available: false });
    const kept = await cli(other.boss, "workspace", "address");
    expect(kept.data).toMatchObject({ slug: `${other.suffix}-co` });
    await checkCooldown(world, nextAllowedAt);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(Date.parse(nextAllowedAt));
    expect(await changeAddress(world, "orchard-labs", "another-suffix")).toBe(200);
  });

  it("serializes competing confirmations and leaves just one audit row", async () => {
    const world = await seedWorld();
    const statuses = await Promise.all(
      ["cedar-orchard", "cedar-studio"].map((slug) =>
        changeAddress(world, `${world.suffix}-co`, slug),
      ),
    );
    expect(statuses.toSorted((one, other) => one - other)).toEqual([200, 429]);
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, world.workspaceId));
    expect(log.filter((row) => row.action === "workspace.address_changed")).toHaveLength(1);
  });
});
