/** The console reaches Drive through /api/drives: the same rules as the agent API, for a member acting as one agent. */
import { driveBuckets } from "@schema";
import { beforeEach, expect, it, vi } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken, signIn, testEnv } from "../../../support/clerk";
import type { TestUser } from "../../../support/clerk";
import { installMemoryDrive } from "../../../support/stores";
import { uniqueName } from "../../../support/unique-name";
import { DriveReply } from "./drive-reply";
import { requireDriveValue } from "./require-drive-value";

vi.mock("void/db", async () => (await import("../../../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../../../support/clerk-backend")).clerkBackendMock(await original()),
);

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };
async function team(): Promise<{ session: string; id: string; who: TestUser }> {
  const id = uniqueName("");
  const who: TestUser = signIn(`drive-owner${id}@example.com`, "Ada", "Lovelace");
  const slug = `drive-team-${id}`;
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Team ${id}`, slug }),
    headers: JSON_HEADERS,
  });
  const { workspace } = z
    .object({ workspace: z.object({ id: z.string(), orgId: z.string() }) })
    .parse(await res.json());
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

async function api(
  cookie: string | undefined,
  agent?: string,
  init: {
    path?: string;
    method?: "POST" | "PUT" | "PATCH" | "DELETE";
    body?: unknown;
    bytes?: Uint8Array;
    headers?: Record<string, string>;
  } = {},
): Promise<DriveReply> {
  const { path = "" } = init;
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
  return DriveReply.read(res);
}

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  installMemoryDrive();
});

it("needs a session, a workspace and an active agent to act as", async () => {
  const t = await team();
  expect((await api(undefined, "ann")).status).toBe(401);
  expect((await api(t.session)).status).toBe(400);
  expect((await api(t.session, "nobody")).status).toBe(404);
  const noOrg = signIn(`${uniqueName("loner")}@example.com`, "No", "Org").token;
  expect((await api(noOrg, "ann")).status).toBeGreaterThanOrEqual(400);
});

it("gives each agent its own private My Drive, and the shared drive's role follows the agent chosen", async () => {
  const t = await team();
  const ann = (await api(t.session, "ann")).drives[0];
  const bob = (await api(t.session, "bob")).drives[0];
  expect(ann.id).not.toBe(bob.id);
  expect((await api(t.session, "bob", { path: `/${ann.id}/nodes` })).status).toBe(404);

  const shared = (await api(t.session, "ann", { method: "POST", body: { name: "Shared" } })).drive;
  expect(shared).toMatchObject({ role: "owner", kind: "shared" });
  expect((await api(t.session, "bob", { path: `/${shared.id}` })).status).toBe(404);
  const granted = await api(t.session, "ann", {
    path: `/${shared.id}/grants`,
    method: "PUT",
    body: { subjectType: "agent", subjectId: bob.owner.id, role: "viewer" },
  });
  expect(granted.status).toBe(200);
  expect((await api(t.session, "bob", { path: `/${shared.id}` })).drive.role).toBe("viewer");
  expect(
    (
      await api(t.session, "bob", {
        path: `/${shared.id}/folders`,
        method: "POST",
        body: { name: "x" },
      })
    ).status,
  ).toBe(403);
});

it("uploads and serves files without exposing the bucket", async () => {
  const t = await team();
  const drive = (await api(t.session, "ann")).drives[0];
  const up = await api(t.session, "ann", {
    path: `/${drive.id}/files?name=${encodeURIComponent("Plan.md")}`,
    method: "POST",
    bytes: new TextEncoder().encode("# Plan"),
    headers: { "content-type": "application/octet-stream" },
  });
  expect(up.status).toBe(201);
  const content = await api(t.session, "ann", { path: `/${drive.id}/files/${up.node.id}/content` });
  expect(content.headers.get("content-type")).toBe("text/markdown; charset=utf-8");
  expect(content.headers.get("cache-control")).toBe("private, no-store");
  expect(new TextDecoder().decode(content.bytes)).toBe("# Plan");
  const [bucket] = await db.select().from(driveBuckets).where(eq(driveBuckets.driveId, drive.id));
  expect(JSON.stringify([...content.headers])).not.toContain(
    requireDriveValue(bucket).physicalName,
  );
});

it("refuses changes from another origin, and never reaches another workspace's drives", async () => {
  const [mine, theirs] = [await team(), await team()];
  const drive = (await api(mine.session, "ann")).drives[0];
  const foreign = await request(`/api/drives?agent=ann`, {
    cookie: mine.session,
    method: "POST",
    body: JSON.stringify({ name: "X" }),
    headers: { origin: "https://evil.example", "content-type": "application/json" },
  });
  expect(foreign.status).toBe(403);
  expect((await api(theirs.session, "ann", { path: `/${drive.id}/nodes` })).status).toBe(404);
  expect(
    (
      await api(theirs.session, "ann", {
        path: `/${drive.id}/files?name=x.txt`,
        method: "POST",
        bytes: new Uint8Array(1),
      })
    ).status,
  ).toBe(404);
});
