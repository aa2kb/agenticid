/**
 * The manager rule lives in database triggers. A later migration that rebuilds `agents` would silently drop them,
 * so this checks them after all migrations; such a migration must create them again.
 */
import type { Pool } from "pg";
import { describe, expect, it } from "vitest";

import { createTestDb } from "../../../support/test-db";

async function seeded(): Promise<Pool> {
  const { client } = await createTestDb();
  for (const ws of ["a", "b"]) {
    await client.query(
      `INSERT INTO workspaces (id, slug, name, mail_domain, created_at) VALUES ('ws_${ws}', '${ws}-co', '${ws}', 'mail.agenticid.cloud', 0)`,
    );
    await client.query(
      `INSERT INTO agents (id, workspace_id, slug, display_name, created_at) VALUES ('ag_${ws}', 'ws_${ws}', 'bot', 'Bot', 0)`,
    );
  }
  return client;
}

describe("agents.manager_id after all migrations", async () => {
  it("keeps the manager triggers", async () => {
    const { rows: names } = await (
      await seeded()
    ).query<{ name: string }>(
      "SELECT tgname AS name FROM pg_trigger WHERE tgrelid = 'agents'::regclass AND tgname LIKE 'agents_manager_%' ORDER BY name",
    );
    expect(names.map((row) => row.name)).toEqual([
      "agents_manager_no_cycle",
      "agents_manager_on_insert",
      "agents_manager_on_update",
    ]);
  });

  it("rejects a reporting loop", async () => {
    const client = await seeded();
    await client.query(
      "INSERT INTO agents (id, workspace_id, slug, display_name, manager_id, created_at) VALUES ('ag_two', 'ws_a', 'two', 'Two', 'ag_a', 0)",
    );
    await client.query(
      "INSERT INTO agents (id, workspace_id, slug, display_name, manager_id, created_at) VALUES ('ag_three', 'ws_a', 'three', 'Three', 'ag_two', 0)",
    );
    await expect(
      client.query("UPDATE agents SET manager_id = 'ag_three' WHERE id = 'ag_a'"),
    ).rejects.toThrow(/manager cycle/);
  });

  it.each([
    ["another workspace's agent", "ag_b"],
    ["itself", "ag_a"],
  ])("rejects %s as manager", async (_label, manager) => {
    await expect(
      (await seeded()).query(`UPDATE agents SET manager_id = '${manager}' WHERE id = 'ag_a'`),
    ).rejects.toThrow(/same workspace/);
    await expect(
      (await seeded()).query(
        `INSERT INTO agents (id, workspace_id, slug, display_name, manager_id, created_at) VALUES ('ag_new', 'ws_a', 'new', 'New', '${manager === "ag_a" ? "ag_new" : manager}', 0)`,
      ),
    ).rejects.toThrow(/same workspace/);
  });
});
