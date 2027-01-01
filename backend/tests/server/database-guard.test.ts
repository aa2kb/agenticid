import { readFileSync, readdirSync } from "node:fs";

import { users } from "@schema";
import { expect, it, vi } from "vitest";
import { sql } from "void/db";

import { db } from "@/server/database";
import { databaseStore } from "@/server/databases/current-store";
import { restStore } from "@/server/databases/customer-d1";

import { testEnv } from "../support/clerk";
import { memoryD1 } from "../support/memory-d1";
import { installDatabases } from "../support/stores";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

it("keeps unguarded handles out of application modules", () => {
  for (const folder of ["lib", "routes", "pages", "middleware", "email", "crons"]) {
    for (const file of readdirSync(folder, { recursive: true, encoding: "utf8" })) {
      if (
        !/\.tsx?$/.test(file) ||
        file.includes(".test.") ||
        (folder === "lib" && file === "database.ts")
      ) {
        continue;
      }
      const source = readFileSync(`${folder}/${file}`, "utf8");
      expect(
        source
          .match(/import\s+[^;]*?from\s+["']void\/db["']/g)
          ?.filter((s) => /\b(db|createDb)\b|\*/.test(s.split(" from ")[0]!)) ?? [],
        file,
      ).toEqual([]);
    }
  }
});

it("refuses writes at both database boundaries, even outside HTTP", async () => {
  const network = vi
    .spyOn(globalThis, "fetch")
    .mockRejectedValue(new Error("unexpected network request"));
  const storage = memoryD1();
  const { uuid } = await storage.create("agenticid-db-frozen");
  installDatabases(storage);
  const memory = databaseStore()!;
  const remote = restStore({ account: "fake", token: "fake" }, async () => true);
  const state = testEnv as typeof testEnv & { CUTOVER_READ_ONLY?: string };
  state.CUTOVER_READ_ONLY = "on";
  try {
    const blocked = { status: 503, code: "temporarily_read_only" };
    for (const key of [
      "insert",
      "update",
      "delete",
      "transaction",
      "batch",
      "$client",
      "session",
    ]) {
      expect(() => Reflect.get(db, key)).toThrow(/Maintenance/);
    }
    for (const query of [
      "INSERT INTO users DEFAULT VALUES",
      "UPDATE users SET email='x'",
      "DELETE FROM users",
      "CREATE TABLE drift(x int)",
      "DROP TABLE users",
      "WITH changed AS (DELETE FROM users RETURNING *) SELECT * FROM changed",
      "SELECT 1; DELETE FROM users",
      "SELECT nextval('counter')",
      "SELECT 1 INTO new_table",
    ]) {
      await expect((async () => await db.execute(sql.raw(query)))()).rejects.toMatchObject(blocked);
      for (const store of [remote, memory]) {
        await expect(
          store.batch(uuid, [{ sql: "SELECT 1" }, { sql: query }]),
        ).rejects.toMatchObject(blocked);
      }
    }
    await expect(
      (async () => await db.select({ n: sql.raw("1; delete from users") }).from(users))(),
    ).rejects.toMatchObject(blocked);
    await expect(remote.create("agenticid-db-new")).rejects.toMatchObject(blocked);
    await expect(memory.create("agenticid-db-new")).rejects.toMatchObject(blocked);
    expect(await memory.batch(uuid, [{ sql: "SELECT 1 AS n" }])).toEqual([[{ n: 1 }]]);
    expect(network).not.toHaveBeenCalled();
  } finally {
    delete state.CUTOVER_READ_ONLY;
    network.mockRestore();
    installDatabases(null);
  }
  expect(await db.select().from(users)).toEqual([]);
});
