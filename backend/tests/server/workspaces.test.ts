/** Creating a workspace: who may, three per person and one per address, nothing left behind, and no cross-customer access. */
import { auditLog, users, workspaces } from "@schema";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { request, TEST_ORIGIN } from "../support/app";
import { signIn, sessionToken, testEnv } from "../support/clerk";
import type { TestUser } from "../support/clerk";
import { uniqueName } from "../support/unique-name";

vi.mock("void/db", async () => (await import("../support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../support/clerk")).voidEnvMock());
const clerkApi = await vi.hoisted(async () =>
  (await import("../support/clerk-backend")).clerkApi(),
);
vi.mock("@clerk/backend", async (original) =>
  (await import("../support/clerk-backend")).clerkBackendMock(await original(), clerkApi),
);

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

const person = (): TestUser => signIn(`${uniqueName("founder")}@example.com`, "Ada", "Lovelace");

function create(who: TestUser, input: unknown, headers: Record<string, string> = JSON_HEADERS) {
  return request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify(input),
    headers,
  });
}

const page = async (path: string, token: string) =>
  (await (await request(path, { cookie: token, document: true })).json()) as Record<string, any>;
const inOrg = ({ clerkUserId: sub, email }: TestUser, id: string): string =>
  sessionToken({ sub, email, first_name: "Ada", last_name: "Lovelace", o: { id } });
const rows = () => db.select().from(workspaces);
const organizationsOf = async ({ clerkUserId: userId }: TestUser) =>
  (await clerkApi.getOrganizationMembershipList({ userId })).data;

beforeEach(() => {
  testEnv.WORKSPACE_CREATORS = "*";
  clerkApi.createOrganization.mockClear();
  clerkApi.deleteOrganization.mockClear();
});

describe("POST /api/workspaces", () => {
  it("creates the organization, the workspace and one audit entry, and opens it for its creator", async () => {
    const ada = person();
    const res = await create(ada, { name: " Acme Labs ", slug: "Acme-Labs" });
    expect(res.status).toBe(201);
    const { workspace } = (await res.json()) as { workspace: { id: string; orgId: string } };
    expect(workspace).toMatchObject({ slug: "acme-labs", name: "Acme Labs" });
    expect(clerkApi.createOrganization).toHaveBeenCalledWith({
      name: "Acme Labs",
      createdBy: ada.clerkUserId,
    });

    const [me] = await db.select().from(users).where(eq(users.email, ada.email));
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, workspace.id));
    expect(log).toMatchObject([
      { action: "workspace.created", actorType: "member", actorId: me?.id, targetId: workspace.id },
    ]);

    const home = await page("/settings", inOrg(ada, workspace.orgId));
    expect(home.console.workspaceName).toBe("Acme Labs");
    expect(home.console.setup).toBeUndefined();
    expect(home.settings.domain.addressPattern).toBe("<agent>.acme-labs@mail.agenticid.cloud");
  });

  it.each([
    ["", 403],
    ["someone-else@example.com", 403],
  ])("is closed unless the signed-in email is listed (%j)", async (creators, status) => {
    testEnv.WORKSPACE_CREATORS = creators;
    const res = await create(person(), {
      name: "Closed",
      slug: "closed-co",
      email: "someone-else@example.com",
    });
    expect(res.status).toBe(status);
    expect(await res.json()).toMatchObject({ error: { code: "not_allowed" } });
    expect(clerkApi.createOrganization).not.toHaveBeenCalled();
  });

  it("is closed when WORKSPACE_CREATORS is not set, and open to a listed email in any case", async () => {
    const ada = person();
    testEnv.WORKSPACE_CREATORS = undefined;
    expect((await create(ada, { name: "Listed", slug: "listed-co" })).status).toBe(403);
    testEnv.WORKSPACE_CREATORS = `other@example.com, ${ada.email.toUpperCase()}`;
    expect((await create(ada, { name: "Listed", slug: "listed-co" })).status).toBe(201);
  });

  it("needs a session, this app's Origin and a JSON body", async () => {
    const ada = person();
    const input = { name: "Acme", slug: "origin-co" };
    const anonymous = await request("/api/workspaces", {
      method: "POST",
      body: JSON.stringify(input),
      headers: JSON_HEADERS,
    });
    expect(anonymous.status).toBe(401);
    expect((await create(ada, input, { "content-type": "application/json" })).status).toBe(403);
    expect(
      (await create(ada, input, { ...JSON_HEADERS, origin: "https://evil.example" })).status,
    ).toBe(403);
    expect(
      (await create(ada, input, { origin: TEST_ORIGIN, "content-type": "text/plain" })).status,
    ).toBe(415);
    expect(clerkApi.createOrganization).not.toHaveBeenCalled();
  });

  it.each(["ab", "-abc", "abc-", "a.b", "under_score", "admin", "aa2kb", "x".repeat(33)])(
    "refuses the address %j",
    async (slug) => {
      const res = await create(person(), { name: "Acme", slug });
      expect(res.status).toBe(400);
      expect(clerkApi.createOrganization).not.toHaveBeenCalled();
    },
  );

  it("allows three workspaces per person and one per address", async () => {
    const ada = person();
    for (const slug of ["first-co", "second-co", "third-co"]) {
      expect((await create(ada, { name: slug, slug })).status).toBe(201);
    }
    const fourth = await create(ada, { name: "Fourth", slug: "fourth-co" });
    expect(fourth.status).toBe(409);
    expect(await fourth.json()).toEqual({
      error: { code: "workspace_limit", message: "You've created 3 teams, the most allowed" },
    });
    expect(await organizationsOf(ada)).toHaveLength(3);
    const { setup } = (await (await request("/api/workspaces", { cookie: ada.token })).json()) as {
      setup: Record<string, any>;
    };
    expect(setup).toMatchObject({ canCreate: false, atLimit: true });
    expect(setup.open.map((w: { name: string }) => w.name).sort()).toEqual([
      "first-co",
      "second-co",
      "third-co",
    ]);

    const other = await create(person(), { name: "Copy", slug: "first-co" });
    expect(await other.json()).toMatchObject({ error: { code: "slug_taken" } });
  });

  it("keeps one workspace and one organization when two requests race for an address", async () => {
    const ada = person();
    // Hold both inside Clerk, so both have passed the check before either writes.
    const createOrg = clerkApi.createOrganization.getMockImplementation()!;
    let release!: () => void;
    const both = new Promise<void>((resolve) => (release = resolve));
    let waiting = 0;
    const held = async (input: Parameters<typeof createOrg>[0]): Promise<{ id: string }> => {
      if (++waiting === 2) release();
      await both;
      return createOrg(input);
    };
    clerkApi.createOrganization.mockImplementationOnce(held).mockImplementationOnce(held);
    const results = await Promise.all([
      create(ada, { name: "Tab one", slug: "tab-co" }),
      create(ada, { name: "Tab two", slug: "tab-co" }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await rows()).filter((w) => w.slug === "tab-co")).toHaveLength(1);
    expect(await organizationsOf(ada)).toHaveLength(1);
    expect(clerkApi.deleteOrganization).toHaveBeenCalledTimes(1);
  });

  it("deletes the new organization when the rows cannot be written", async () => {
    const before = await rows();
    const signed = person();
    expect((await request("/api/me", { cookie: signed.token })).status).toBe(200);
    const batch = vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("Database is down"));
    const res = await create(signed, { name: "Broken", slug: "broken-co" });
    batch.mockRestore();
    expect(res.status).toBe(500);
    expect(clerkApi.deleteOrganization).toHaveBeenCalledTimes(1);
    expect(await organizationsOf(signed)).toEqual([]);
    expect(await rows()).toHaveLength(before.length);
  });

  it("keeps the organization when the rows were written but the answer was lost", async () => {
    const signed = person();
    expect((await request("/api/me", { cookie: signed.token })).status).toBe(200);
    const write = db.transaction.bind(db);
    const batch = vi.spyOn(db, "transaction").mockImplementationOnce(async (queries) => {
      await write(queries);
      throw new Error("connection lost");
    });
    const res = await create(signed, { name: "Lost Answer", slug: "lost-answer" });
    batch.mockRestore();
    expect(res.status).toBe(201);
    expect(clerkApi.deleteOrganization).not.toHaveBeenCalled();
  });

  it("writes nothing when Clerk refuses", async () => {
    clerkApi.createOrganization.mockRejectedValueOnce(new Error("organizations are off"));
    const before = (await rows()).length;
    const res = await create(person(), { name: "Nope", slug: "nope-co" });
    expect(res.status).toBe(502);
    expect(await rows()).toHaveLength(before);
  });
});

describe("a signed-in session without an active workspace", () => {
  it("offers to create one only to people who may", async () => {
    const ada = person();
    expect((await page("/", ada.token)).console.setup).toEqual({ open: [], canCreate: true });
    testEnv.WORKSPACE_CREATORS = "";
    expect((await page("/", ada.token)).console.setup).toEqual({ open: [], canCreate: false });
  });

  it("offers only the workspaces of the person's own organizations", async () => {
    const ada = person();
    const bob = person();
    const made = (await (await create(ada, { name: "Ada Co", slug: "ada-co" })).json()) as {
      workspace: { orgId: string };
    };
    await create(bob, { name: "Bob Co", slug: "bob-co" });
    expect((await page("/agents", ada.token)).console.setup).toEqual({
      open: [{ orgId: made.workspace.orgId, name: "Ada Co" }],
      canCreate: true,
    });
  });

  it("offers nothing to create while the memberships cannot be read", async () => {
    clerkApi.getOrganizationMembershipList.mockRejectedValueOnce(new Error("Clerk is down"));
    expect((await page("/", person().token)).console.setup).toEqual({
      open: [],
      canCreate: false,
      unchecked: true,
    });
  });

  it("answers the same choices on GET /api/workspaces, to signed-in people only", async () => {
    const ada = person();
    const { workspace } = (await (
      await create(ada, { name: "Recheck Co", slug: "recheck-co" })
    ).json()) as { workspace: { orgId: string } };
    const res = await request("/api/workspaces", { cookie: ada.token });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({
      setup: { open: [{ orgId: workspace.orgId, name: "Recheck Co" }], canCreate: true },
    });
    expect((await request("/api/workspaces")).status).toBe(401);
  });

  it("returns no workspace details to someone who is not a member and may not create", async () => {
    await create(person(), { name: "Private Co", slug: "private-co" });
    testEnv.WORKSPACE_CREATORS = "";
    const body = await (await request("/api/workspaces", { cookie: person().token })).text();
    expect(JSON.parse(body)).toEqual({ setup: { open: [], canCreate: false } });
    expect(body).not.toContain("Private");
  });
});
