import "./setup";
import { describe, expect, it } from "vitest";

import { request } from "../../../support/app";
import { testEnv } from "../../../support/clerk";
import { clerkDouble } from "./clerk-double";
import { consoleOf, createWorkspace, person, workspaceIn } from "./founder";

describe("a signed-in session without an active workspace", () => {
  it("offers to create one only to people who may", async () => {
    const ada = person();
    expect((await consoleOf("/", ada.token)).setup).toEqual({ open: [], canCreate: true });
    testEnv.WORKSPACE_CREATORS = "";
    expect((await consoleOf("/", ada.token)).setup).toEqual({ open: [], canCreate: false });
  });

  it("offers only the workspaces of the person's own organizations", async () => {
    const ada = person();
    const bob = person();
    const made = await workspaceIn(await createWorkspace(ada, { name: "Ada Co", slug: "ada-co" }));
    await createWorkspace(bob, { name: "Bob Co", slug: "bob-co" });
    expect((await consoleOf("/agents", ada.token)).setup).toEqual({
      open: [{ orgId: made.orgId, name: "Ada Co" }],
      canCreate: true,
    });
  });

  it("offers nothing to create while the memberships cannot be read", async () => {
    clerkDouble.getOrganizationMembershipList.mockRejectedValueOnce(new Error("Clerk is down"));
    expect((await consoleOf("/", person().token)).setup).toEqual({
      open: [],
      canCreate: false,
      unchecked: true,
    });
  });

  it("answers the same choices on GET /api/workspaces, to signed-in people only", async () => {
    const ada = person();
    const input = { name: "Recheck Co", slug: "recheck-co" };
    const workspace = await workspaceIn(await createWorkspace(ada, input));
    const res = await request("/api/workspaces", { cookie: ada.token });
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.json()).toEqual({
      setup: { open: [{ orgId: workspace.orgId, name: "Recheck Co" }], canCreate: true },
    });
    expect((await request("/api/workspaces")).status).toBe(401);
  });

  it("returns no workspace details to someone who is not a member and may not create", async () => {
    await createWorkspace(person(), { name: "Private Co", slug: "private-co" });
    testEnv.WORKSPACE_CREATORS = "";
    const body = await (await request("/api/workspaces", { cookie: person().token })).text();
    expect(JSON.parse(body)).toEqual({ setup: { open: [], canCreate: false } });
    expect(body).not.toContain("Private");
  });
});
