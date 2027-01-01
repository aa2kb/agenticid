/** The console reaches Calendar and Tasks through /api/calendar and /api/tasks: the same rules as the agent API, for a signed-in member. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { request, TEST_ORIGIN } from "../support/app";
import { sessionToken, signIn, testEnv } from "../support/clerk";
import { installMemoryDrive } from "../support/stores";
import { uniqueName } from "../support/unique-name";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original()),
);

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };
async function workspace() {
  const id = uniqueName("");
  const who = signIn(`planning-owner${id}@example.com`, "Ada", "Lovelace");
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Planning ${id}`, slug: `planning-${id}` }),
    headers: JSON_HEADERS,
  });
  const { workspace } = (await res.json()) as { workspace: { id: string; orgId: string } };
  const session = (rol: string) =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: workspace.orgId, rol },
    });
  const admin = session("admin");
  for (const agent of ["ann", "bob"]) {
    expect(
      (
        await request("/api/agents", {
          cookie: admin,
          method: "POST",
          body: JSON.stringify({ firstName: agent, slug: agent }),
          headers: JSON_HEADERS,
        })
      ).status,
    ).toBe(201);
  }
  return { admin, member: session("basic_member") };
}

async function call(
  cookie: string,
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
  headers?: Record<string, string>,
) {
  const res = await request(path, {
    cookie,
    method: method === "GET" ? undefined : method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers:
      headers ??
      (method === "GET" ? undefined : body === undefined ? { origin: TEST_ORIGIN } : JSON_HEADERS),
  });
  const json = (res.headers.get("content-type") ?? "").includes("json");
  return { status: res.status, ok: res.ok, data: (json ? await res.json() : null) as any };
}

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  installMemoryDrive();
});

const event = {
  title: "Standup",
  start: "2026-12-14T09:00:00+04:00",
  end: "2026-12-14T09:30:00+04:00",
};

describe("the console's Calendar routes", () => {
  it("lets an admin run an agent's calendar, lets a read-only member look only, and shuts everyone else out", async () => {
    const w = await workspace();
    const other = await workspace();
    expect((await call("", "GET", "/api/calendar/events?agent=ann")).status).toBe(401);
    const made = await call(w.admin, "POST", "/api/calendar/events?agent=ann", event);
    expect(made.status).toBe(201);
    const id = made.data.event.id as string;
    const listed = await call(
      w.admin,
      "GET",
      "/api/calendar/events?agent=ann&from=2026-12-01&to=2026-12-31",
    );
    expect(listed.data.events.map((e: { id: string }) => e.id)).toEqual([id]);
    // Reading as a read-only member works; every change is refused.
    expect((await call(w.member, "GET", `/api/calendar/events/${id}?agent=ann`)).status).toBe(200);
    expect((await call(w.member, "POST", "/api/calendar/events?agent=ann", event)).status).toBe(
      403,
    );
    expect(
      (await call(w.member, "PATCH", `/api/calendar/events/${id}?agent=ann`, { title: "Changed" }))
        .status,
    ).toBe(403);
    expect((await call(w.member, "DELETE", `/api/calendar/events/${id}?agent=ann`)).status).toBe(
      403,
    );
    // Another agent's calendar is a different calendar, and another workspace sees nothing of it.
    expect(
      (await call(w.admin, "GET", "/api/calendar/events?agent=bob&from=2026-12-01&to=2026-12-31"))
        .data.events,
    ).toEqual([]);
    expect(
      (await call(other.admin, "GET", `/api/calendar/events/${id}?agent=ann`)).status,
    ).toBeGreaterThanOrEqual(400);
    // A change must come from the app itself.
    expect(
      (
        await call(w.admin, "DELETE", `/api/calendar/events/${id}?agent=ann`, undefined, {
          origin: "https://evil.example.com",
        })
      ).status,
    ).toBe(403);
    // The deadline overlay answers for the same agent and stays empty until tasks exist.
    expect(
      (
        await call(
          w.admin,
          "GET",
          "/api/calendar/task-deadlines?agent=ann&from=2026-12-01&to=2026-12-31",
        )
      ).data.deadlines,
    ).toEqual([]);
    expect((await call(w.admin, "DELETE", `/api/calendar/events/${id}?agent=ann`)).ok).toBe(true);
  });
});

describe("the console's Tasks routes", () => {
  it("keeps lists and tasks to the signed-in admin, read-only for members, and feeds the deadline overlay", async () => {
    const w = await workspace();
    const other = await workspace();
    const list = await call(w.admin, "POST", "/api/tasks/lists?agent=ann", { name: "Launch" });
    expect(list.status).toBe(201);
    const listId = list.data.list.id as string;
    const made = await call(w.admin, "POST", `/api/tasks?agent=ann`, {
      list: listId,
      title: "Ship it",
      assignee: "ann",
      dueDate: "2026-12-15",
    });
    expect(made.status).toBe(201);
    const taskId = made.data.task.id as string;
    expect(
      (await call(w.member, "GET", `/api/tasks?agent=ann&list=${listId}`)).data.tasks.map(
        (t: { id: string }) => t.id,
      ),
    ).toEqual([taskId]);
    expect(
      (await call(w.member, "POST", `/api/tasks?agent=ann`, { list: listId, title: "Nope" }))
        .status,
    ).toBe(403);
    expect(
      (await call(w.member, "PATCH", `/api/tasks/${taskId}?agent=ann`, { status: "done" })).status,
    ).toBe(403);
    expect(
      (
        await call(
          w.admin,
          "GET",
          `/api/calendar/task-deadlines?agent=ann&from=2026-12-01&to=2026-12-31`,
        )
      ).data.deadlines.map((d: { taskId: string }) => d.taskId),
    ).toEqual([taskId]);
    expect(
      (await call(w.admin, "PATCH", `/api/tasks/${taskId}?agent=ann`, { status: "done" })).data.task
        .status,
    ).toBe("done");
    expect(
      (
        await call(
          w.admin,
          "GET",
          `/api/calendar/task-deadlines?agent=ann&from=2026-12-01&to=2026-12-31`,
        )
      ).data.deadlines,
    ).toEqual([]);
    expect(
      (await call(other.admin, "GET", `/api/tasks/${taskId}?agent=ann`)).status,
    ).toBeGreaterThanOrEqual(400);
    // A personal list takes only its owner or nobody.
    expect(
      (
        await call(w.admin, "POST", `/api/tasks?agent=ann`, {
          list: listId,
          title: "Wrong",
          assignee: "bob",
        })
      ).data.error.code,
    ).toBe("invalid_assignee");
  });
});
