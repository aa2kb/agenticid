/** The console reaches Drive through /api/drives: the same rules as the agent API, for a member acting as one agent. */
import { driveBuckets } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { memoryStore, useStore } from "@/server/drive/store";
import type { MemoryStore } from "@/server/drive/store";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import type { TestUser } from "../support/clerk";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };
let n = 0;
let store: MemoryStore;

async function team() {
  const who: TestUser = signIn(`drive-owner${++n}@example.com`, "Ada", "Lovelace");
  const slug = `drive-team-${n}`;
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Team ${n}`, slug }),
    headers: JSON_HEADERS,
  });
  const { workspace } = (await res.json()) as { workspace: { id: string; orgId: string } };
  const session = sessionToken({
    sub: who.clerkUserId,
    email: who.email,
    first_name: "Ada",
    last_name: "Lovelace",
    o: { id: workspace.orgId, rol: "admin" },
  });
  for (const agent of ["ann", "bob"]) {
    const added = await request("/api/agents", {
      cookie: session,
      method: "POST",
      body: JSON.stringify({ firstName: agent, lastName: "Bot", slug: agent }),
      headers: JSON_HEADERS,
    });
    expect(added.status).toBe(201);
  }
  return { session, id: workspace.id, who };
}

type Json = { status: number; data: any; headers: Headers };
async function api(
  cookie: string | undefined,
  agent: string | undefined,
  path: string,
  init: {
    method?: "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    bytes?: Uint8Array;
    headers?: Record<string, string>;
  } = {},
): Promise<Json> {
  const url = `/api/drives${path}${path.includes("?") ? "&" : "?"}${agent ? `agent=${agent}` : ""}`;
  const res = await request(url, {
    cookie,
    method: init.method,
    body: init.bytes ?? (init.body === undefined ? undefined : JSON.stringify(init.body)),
    headers: init.method
      ? {
          origin: TEST_ORIGIN,
          ...(init.bytes ? {} : { "content-type": "application/json" }),
          ...init.headers,
        }
      : init.headers,
  });
  const json = (res.headers.get("content-type") ?? "").includes("json");
  return {
    status: res.status,
    headers: res.headers,
    data: json ? await res.json() : new Uint8Array(await res.arrayBuffer()),
  };
}

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  store = memoryStore();
  useStore(store);
});

describe("/api/drives", () => {
  it("needs a session, a workspace and an active agent to act as", async () => {
    const t = await team();
    expect((await api(undefined, "ann", "")).status).toBe(401);
    expect((await api(t.session, undefined, "")).status).toBe(400);
    expect((await api(t.session, "nobody", "")).status).toBe(404);
    const noOrg = signIn(`loner${++n}@example.com`, "No", "Org").token;
    expect((await api(noOrg, "ann", "")).status).toBeGreaterThanOrEqual(400);
  });

  it("gives each agent its own private My Drive, and the shared drive's role follows the agent chosen", async () => {
    const t = await team();
    const ann = (await api(t.session, "ann", "")).data.drives[0];
    const bob = (await api(t.session, "bob", "")).data.drives[0];
    expect(ann.id).not.toBe(bob.id);
    expect((await api(t.session, "bob", `/${ann.id}/nodes`)).status).toBe(404);

    const shared = (await api(t.session, "ann", "", { method: "POST", body: { name: "Shared" } }))
      .data.drive;
    expect(shared).toMatchObject({ role: "owner", kind: "shared" });
    expect((await api(t.session, "bob", `/${shared.id}`)).status).toBe(404);
    const granted = await api(t.session, "ann", `/${shared.id}/grants`, {
      method: "PUT",
      body: { subjectType: "agent", subjectId: bob.owner.id, role: "viewer" },
    });
    expect(granted.status).toBe(200);
    expect((await api(t.session, "bob", `/${shared.id}`)).data.drive.role).toBe("viewer");
    expect(
      (
        await api(t.session, "bob", `/${shared.id}/folders`, {
          method: "POST",
          body: { name: "x" },
        })
      ).status,
    ).toBe(403);
  });

  it("uploads and serves files without exposing the bucket", async () => {
    const t = await team();
    const drive = (await api(t.session, "ann", "")).data.drives[0];
    const up = await api(
      t.session,
      "ann",
      `/${drive.id}/files?name=${encodeURIComponent("Plan.md")}`,
      {
        method: "POST",
        bytes: new TextEncoder().encode("# Plan"),
        headers: { "content-type": "application/octet-stream" },
      },
    );
    expect(up.status).toBe(201);
    const content = await api(t.session, "ann", `/${drive.id}/files/${up.data.node.id}/content`);
    expect(content.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
    expect(content.headers.get("cache-control")).toBe("private, no-store");
    expect(new TextDecoder().decode(content.data)).toBe("# Plan");
    const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, drive.id));
    expect(JSON.stringify([...content.headers])).not.toContain(bucket!.physicalName);
  });

  it("refuses changes from another origin, and never reaches another workspace's drives", async () => {
    const [mine, theirs] = [await team(), await team()];
    const drive = (await api(mine.session, "ann", "")).data.drives[0];
    const foreign = await request(`/api/drives?agent=ann`, {
      cookie: mine.session,
      method: "POST",
      body: JSON.stringify({ name: "X" }),
      headers: { origin: "https://evil.example", "content-type": "application/json" },
    });
    expect(foreign.status).toBe(403);
    expect((await api(theirs.session, "ann", `/${drive.id}/nodes`)).status).toBe(404);
    expect(
      (
        await api(theirs.session, "ann", `/${drive.id}/files?name=x.txt`, {
          method: "POST",
          bytes: new Uint8Array(1),
        })
      ).status,
    ).toBe(404);
  });
});
