import "./setup";
import { assert, describe, expect, it, vi } from "vitest";
import type { Mock } from "vitest";
import { z } from "zod";

import type { navigationSchema } from "@/server/databases/navigation-schemas";

import { databaseOutput as output } from "../../../../support/database-output";
import { deferred } from "../../../../support/deferred";
import { memoryD1 } from "../../../../support/memory-d1";
import type { MemoryD1 } from "../../../../support/memory-d1";
import { installDatabases } from "../../../../support/stores";
import { seedWorld } from "../../../../support/teams-world";
import type { World } from "../../../../support/teams-world";
import { apiDatabases } from "./api-surface";
import { CUSTOMER_FIELDS } from "./customer-fields";
import type { DatabasesSurface } from "./databases-surface";
import { newDatabase } from "./items-database";
import { databasesSurfaces } from "./surfaces";

type Page = z.output<typeof navigationSchema>;
/** Ann's databases: one with a table of hers, an empty one and an archived one. */
type Catalogs = { store: MemoryD1; world: World; id: string; empty: string; archived: string };

const READY = { state: "ready", can: { open: true, retry: false } };
const UNAVAILABLE = { state: "unavailable", tables: [], can: { open: false, retry: true } };

async function seedCatalogs(): Promise<Catalogs> {
  const store = memoryD1();
  installDatabases(store);
  const world = await seedWorld();
  const id = await newDatabase(world.ann, "Orders");
  const empty = await newDatabase(world.ann, "Empty");
  const archived = await newDatabase(world.ann, "Archived");
  await apiDatabases.archive(world.ann, archived);
  const orders = { key: "orders", label: "My orders", fields: CUSTOMER_FIELDS };
  await apiDatabases.createTable(world.ann, id, orders);
  await apiDatabases.createTable(world.ann, id, { key: "old" });
  expect((await apiDatabases.archiveTable(world.ann, [id, "old"])).ok).toBe(true);
  return { store, world, id, empty, archived };
}

/** Reads both pages of one database each, with one look at each catalog and no fields loaded. */
async function checkPages(surface: DatabasesSurface, catalogs: Catalogs): Promise<[Page, Page]> {
  const { store, world, id, empty } = catalogs;
  const batch = vi.spyOn(store, "batch");
  batch.mockClear();
  const page = output.navigation(await surface.navigation(world.ann, { limit: 1 }));
  const cursor = z.string().parse(page.next);
  expect(batch).toHaveBeenCalledTimes(1);
  const statements = batch.mock.calls[0]?.[1];
  expect(statements).toHaveLength(1);
  const sql = statements?.[0]?.sql;
  expect(statements).toEqual([{ sql }]);
  expect(sql).toMatch(/^SELECT "key", "label" FROM "_ag_tables"/);
  expect(cursor).toBe(page.databases[0]?.id);
  const last = output.navigation(await surface.navigation(world.ann, { limit: 1, cursor }));
  expect(last.next).toBeNull();
  expect([...page.databases, ...last.databases]).toEqual(
    [
      { ...READY, id, tables: [{ key: "orders", label: "My orders" }] },
      { ...READY, id: empty, tables: [] },
    ].toSorted((one, other) => one.id.localeCompare(other.id)),
  );
  return [page, last];
}

async function checkRefusals(
  surface: DatabasesSurface,
  { world, id, archived }: Catalogs,
  cursor: string,
): Promise<void> {
  const refused = async (page: {
    databaseId?: string;
    limit?: number;
    cursor?: string;
  }): Promise<string | null | undefined> => (await surface.navigation(world.ann, page)).code;
  expect(await refused({ databaseId: archived })).toBe("not_found");
  expect(await refused({ limit: 101 })).toBe("invalid_request");
  expect(await refused({ databaseId: id, cursor })).toBe("invalid_request");
}

/** One catalog fails: the other still shows, and asking for the failed one alone brings it back. */
async function checkOneFailure(
  surface: DatabasesSurface,
  { store, world }: Catalogs,
  [page, last]: [Page, Page],
): Promise<Mock> {
  const batch = vi.spyOn(store, "batch");
  store.failBatch.times = 1;
  const partial = output.navigation(await surface.navigation(world.ann));
  const first = partial.databases[0];
  assert.isDefined(first);
  expect(first).toEqual({ ...UNAVAILABLE, id: page.next });
  expect(partial.databases[1]).toEqual(last.databases[0]);
  batch.mockClear();
  const retried = await surface.navigation(world.ann, { databaseId: first.id });
  expect(retried.data).toEqual({ databases: page.databases, next: null });
  expect(batch).toHaveBeenCalledTimes(1);
  return batch;
}

describe("database navigation", () => {
  it("pages visible databases on both interfaces and isolates a failed catalog without loading fields", async () => {
    const catalogs = await seedCatalogs();
    for (const surface of databasesSurfaces) {
      const pages = await checkPages(surface, catalogs);
      await checkRefusals(surface, catalogs, z.string().parse(pages[0].next));
      const batch = await checkOneFailure(surface, catalogs, pages);
      const unseen = await surface.navigation(catalogs.world.cy);
      expect(unseen.data).toEqual({ databases: [], next: null });
      expect(batch).toHaveBeenCalledTimes(1);
    }
  });

  it("never provisions storage on a navigation read and starts independent catalogs together", async () => {
    const store = memoryD1();
    installDatabases(store);
    const world = await seedWorld();
    await newDatabase(world.ann, "First");
    await newDatabase(world.ann, "Second");
    store.failCreate.times = 1;
    const failed = await newDatabase(world.ann, "Offline");
    const second = deferred();
    // The first catalog answers only once the second one has been asked.
    const batch = vi
      .spyOn(store, "batch")
      .mockImplementationOnce(async () => {
        await second.promise;
        return [[]];
      })
      .mockImplementationOnce(async () => {
        second.resolve();
        return [[]];
      });
    const page = output.navigation(await apiDatabases.navigation(world.ann));
    expect(page.databases).toContainEqual({ ...UNAVAILABLE, id: failed });
    expect(batch).toHaveBeenCalledTimes(2);
    expect(store.creates).toHaveLength(3);
  });
});
