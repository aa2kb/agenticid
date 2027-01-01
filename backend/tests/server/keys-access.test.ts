import { agents, apiKeys, messages } from "@schema";
import { describe, it, expect, vi } from "vitest";
import { db, eq } from "void/db";

import { request } from "../support/app";
import { api, cli, seedWorld } from "../support/teams-world";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());

describe("Agent-level access", () => {
  it("applies Admin to every key without granting profile edits and keeps independent keys", async () => {
    const { boss, ann, bob } = await seedWorld();
    const issued = await cli(
      boss,
      "keys",
      "create",
      "--agent",
      ann.slug,
      "--name",
      "Test backup",
      "--role",
      "admin",
    );
    expect(issued.data.apiKey).toMatchObject({ agentId: ann.id, name: "Test backup" });
    const backup = { key: issued.data.key };
    for (const caller of [ann, backup]) {
      expect((await cli(caller, "whoami")).data.agent).toMatchObject({ id: ann.id, role: "admin" });
      expect((await api(caller, "GET", "/v1/keys")).data.apiKeys).toHaveLength(6);
      expect((await cli(caller, "keys", "list", "--agent", ann.id)).data.apiKeys).toHaveLength(2);
      expect(
        (await api(caller, "PATCH", `/v1/agents/${bob.id}`, { title: "Test", role: "agent" }))
          .status,
      ).toBe(403);
    }
    const extra = await api(backup, "POST", `/v1/agents/${ann.id}/keys`, {
      name: "Test extra",
    });
    expect(extra.status).toBe(201);
    expect((await cli(backup, "keys", "revoke", extra.data.apiKey.id, "--yes")).ok).toBe(true);
    expect((await api(extra.data, "GET", "/v1/me")).status).toBe(401);
    expect((await cli(boss, "agents", "update", ann.slug, "--role", "agent")).ok).toBe(true);
    for (const caller of [ann, backup]) {
      expect((await api(caller, "GET", "/v1/me")).data.agent.role).toBe("agent");
      const list = (await cli(caller, "keys", "list")).data.apiKeys;
      expect(list).toHaveLength(3);
      expect(JSON.stringify(list)).not.toContain(backup.key);
      expect((await cli(caller, "keys", "rotate", "--yes")).code).toBe("forbidden");
      expect(
        (await cli(caller, "keys", "create", "--agent", ann.id, "--name", "Denied")).code,
      ).toBe("forbidden");
      expect((await cli(caller, "keys", "revoke", issued.data.apiKey.id, "--yes")).code).toBe(
        "forbidden",
      );
      expect((await cli(caller, "agents", "update", ann.slug, "--role", "admin")).code).toBe(
        "forbidden",
      );
    }
    for (const query of ["", "?type=keys"]) {
      const activity = await api(ann, "GET", `/v1/agents/${ann.id}/activity${query}`);
      expect(activity.status).toBe(200);
      for (const action of [
        "agent.role_admin",
        "agent.role_agent",
        "api_key.issued",
        "api_key.revoked",
      ]) {
        expect(JSON.stringify(activity.data)).toContain(action);
      }
    }
    expect(
      JSON.stringify((await api(bob, "GET", `/v1/agents/${ann.id}/activity`)).data),
    ).not.toContain("Test backup");
    await expect(
      db
        .update(apiKeys)
        .set({ agentId: bob.id })
        .where(eq(apiKeys.id, issued.data.apiKey.id))
        .execute(),
    ).rejects.toThrow();
  });

  it("does not elevate a legacy manager or let one cross a workspace", async () => {
    const { boss, bob } = await seedWorld();
    const other = await seedWorld();
    for (const path of ["/v1/me/messages?agent=", "/v1/keys?agent=", "/v1/drives?agent="]) {
      expect((await api(boss, "GET", path + other.bob.id)).status).toBe(404);
    }
    expect((await api(boss, "PATCH", `/v1/agents/${other.bob.id}`, { role: "admin" })).status).toBe(
      404,
    );
    expect((await api(boss, "DELETE", `/v1/keys/key_${other.bob.id}`)).status).toBe(404);
    await db.update(agents).set({ role: "agent" }).where(eq(agents.id, boss.id));
    expect(
      (await api(boss, "PATCH", `/v1/agents/${bob.id}`, { title: "Test retained" })).status,
    ).toBe(200);
    expect((await api(boss, "PATCH", `/v1/agents/${bob.id}`, { role: "admin" })).status).toBe(403);
    expect((await api(boss, "POST", `/v1/agents/${bob.id}/keys`)).status).toBe(403);
    expect((await api(boss, "GET", `/v1/agents/${bob.id}/profile`)).data.agent.id).toBe(bob.id);
    expect((await cli(boss, "mail", "list", "--agent", bob.id)).code).toBe("forbidden");
    expect((await api(boss, "GET", "/v1/keys")).data.apiKeys).toHaveLength(1);
  });

  it("reads the selected agent, keeps the caller, rejects write selectors and stops at demotion", async () => {
    const { boss, ann, bob } = await seedWorld();
    const mcp = async () =>
      (
        await api(ann, "POST", "/mcp", {
          jsonrpc: "2.0",
          id: 1,
          method: "tools/call",
          params: { name: "list_messages", arguments: { agent: bob.id } },
        })
      ).data.result;
    const message = `msg_test_${bob.id}`;
    await db.insert(messages).values({
      id: message,
      workspaceId: (await db.select().from(agents).where(eq(agents.id, bob.id)))[0]!.workspaceId,
      agentId: bob.id,
      mailboxId: `mb_${bob.id}`,
      envelopeFrom: "test@example.com",
      envelopeTo: "test@example.com",
      fromAddress: "test@example.com",
      subject: "Test private mail",
      sizeBytes: 1,
      rawKey: "test",
      direction: "in",
      threadId: message,
      receivedAt: new Date(),
    });
    const drives = await cli(bob, "drive", "list");
    expect(drives.data.drives.length).toBeGreaterThan(0);
    for (const role of ["admin", "agent"]) {
      expect((await api(boss, "PATCH", `/v1/agents/${ann.id}`, { role })).status).toBe(200);
      for (const [path, command] of [
        ["/v1/drives", "drive"],
        ["/v1/me/messages", "mail"],
        ["/v1/databases", "databases"],
        ["/v1/repos", "repos"],
      ] as const) {
        const rest = await api(ann, "GET", `${path}?agent=${bob.id}`);
        const terminal = await cli(ann, command, "list", "--agent", bob.slug);
        if (role === "admin") {
          expect(rest.status, path).toBe(200);
          expect(terminal.data, command).toEqual(rest.data);
          if (command === "drive") expect(rest.data).toEqual(drives.data);
        } else {
          expect(rest.status).toBe(403);
          expect(terminal.code).toBe("forbidden");
        }
      }
      const result = await mcp();
      expect(Boolean(result.isError)).toBe(role !== "admin");
      if (role === "admin") {
        expect(JSON.stringify(result.structuredContent)).toContain(message);
        expect(
          JSON.stringify((await cli(ann, "mail", "list", "--agent", bob.slug)).data),
        ).toContain(message);
        expect(JSON.stringify((await cli(ann, "mail", "list")).data)).not.toContain(message);
        const ref = `/v1/items/resolve?ref=inbox/${bob.id}`;
        expect((await api(ann, "GET", `${ref}&agent=${bob.id}`)).data.item.access).toEqual({
          read: true,
          comment: false,
        });
        expect((await api(ann, "GET", ref)).status).toBe(404);
        expect(
          (
            await api(ann, "PATCH", `/v1/me/messages/${message}?agent=${bob.id}`, {
              read: true,
            })
          ).status,
        ).toBe(400);
        expect((await api(ann, "PATCH", `/v1/me/messages/${message}`, { read: true })).status).toBe(
          404,
        );
      }
      expect(
        (await api(ann, "POST", `/v1/drives?agent=${bob.id}`, { name: "Test denied" })).status,
      ).toBe(400);
      expect((await api(ann, "GET", "/v1/me")).data.agent.id).toBe(ann.id);
    }
    const wrong = await request(`/v1/agents/${boss.id}/keys`, {
      method: "POST",
      bearer: boss.key,
      body: "not JSON",
      headers: { "content-type": "text/plain" },
    });
    expect(wrong.status).toBe(415);
    expect((await api(boss, "GET", "/v1/me")).status).toBe(200);
  });
});
