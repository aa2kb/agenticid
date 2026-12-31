/**
 * The manager rule lives in database triggers. A later migration that rebuilds `agents` would silently drop them,
 * so this checks them after all migrations; such a migration must create them again.
 */
import { describe, expect, it } from "vitest";
import { createTestDb } from "../support/test-db";

function seeded() {
  const { sqlite } = createTestDb();
  for (const ws of ["a", "b"]) {
    sqlite.exec(`INSERT INTO workspaces (id, slug, name, mail_domain, created_at) VALUES ('ws_${ws}', '${ws}-co', '${ws}', 'mail.agenticid.cloud', 0)`);
    sqlite.exec(`INSERT INTO agents (id, workspace_id, slug, display_name, created_at) VALUES ('ag_${ws}', 'ws_${ws}', 'bot', 'Bot', 0)`);
  }
  return sqlite;
}

describe("agents.manager_id after all migrations", () => {
  it("keeps the manager triggers", () => {
    const names = seeded().prepare("SELECT name FROM sqlite_master WHERE type = 'trigger' AND tbl_name = 'agents' AND name LIKE 'agents_manager_%' ORDER BY name").all();
    expect(names.map((row) => row.name)).toEqual(["agents_manager_no_cycle", "agents_manager_on_insert", "agents_manager_on_update"]);
  });

  it("rejects a reporting loop", () => {
    const sqlite = seeded();
    sqlite.exec("INSERT INTO agents (id, workspace_id, slug, display_name, manager_id, created_at) VALUES ('ag_two', 'ws_a', 'two', 'Two', 'ag_a', 0)");
    sqlite.exec("INSERT INTO agents (id, workspace_id, slug, display_name, manager_id, created_at) VALUES ('ag_three', 'ws_a', 'three', 'Three', 'ag_two', 0)");
    expect(() => sqlite.exec("UPDATE agents SET manager_id = 'ag_three' WHERE id = 'ag_a'")).toThrow(/manager cycle/);
  });

  it.each([
    ["another workspace's agent", "ag_b"],
    ["itself", "ag_a"],
  ])("rejects %s as manager", (_label, manager) => {
    expect(() => seeded().exec(`UPDATE agents SET manager_id = '${manager}' WHERE id = 'ag_a'`)).toThrow(/same workspace/);
    expect(() =>
      seeded().exec(
        `INSERT INTO agents (id, workspace_id, slug, display_name, manager_id, created_at) VALUES ('ag_new', 'ws_a', 'new', 'New', '${manager === "ag_a" ? "ag_new" : manager}', 0)`,
      ),
    ).toThrow(/same workspace/);
  });
});
