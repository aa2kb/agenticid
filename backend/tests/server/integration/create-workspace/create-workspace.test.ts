import "./setup";
import { auditLog, users } from "@schema";
import { describe, expect, it } from "vitest";
import { db, eq } from "void/db";
import { z } from "zod";

import { request } from "../../../support/app";
import { clerkDouble } from "./clerk-double";
import {
  createWorkspace,
  inOrganization,
  organizationsOf,
  pageData,
  person,
  workspaceIn,
} from "./founder";

const choices = z.object({
  setup: z.looseObject({ open: z.array(z.looseObject({ name: z.string() })) }),
});

describe("POST /api/workspaces", () => {
  it("creates the organization, the workspace and one audit entry, and opens it for its creator", async () => {
    const ada = person();
    const res = await createWorkspace(ada, { name: " Acme Labs ", slug: "Acme-Labs" });
    expect(res.status).toBe(201);
    const workspace = await workspaceIn(res);
    expect(workspace).toMatchObject({ slug: "acme-labs", name: "Acme Labs" });
    expect(clerkDouble.createOrganization).toHaveBeenCalledWith({
      name: "Acme Labs",
      createdBy: ada.clerkUserId,
    });

    const [me] = await db.select().from(users).where(eq(users.email, ada.email));
    const log = await db.select().from(auditLog).where(eq(auditLog.workspaceId, workspace.id));
    expect(log).toMatchObject([
      { action: "workspace.created", actorType: "member", actorId: me?.id, targetId: workspace.id },
    ]);

    const home = await pageData("/settings", inOrganization(ada, workspace.orgId));
    expect(home).toMatchObject({
      console: { workspaceName: "Acme Labs" },
      settings: { domain: { addressPattern: "<agent>.acme-labs@mail.agenticid.cloud" } },
    });
    expect(home).not.toHaveProperty("console.setup");
  });

  it("allows three workspaces per person and one per address", async () => {
    const ada = person();
    for (const slug of ["first-co", "second-co", "third-co"]) {
      expect((await createWorkspace(ada, { name: slug, slug })).status).toBe(201);
    }
    const fourth = await createWorkspace(ada, { name: "Fourth", slug: "fourth-co" });
    expect(fourth.status).toBe(409);
    expect(await fourth.json()).toEqual({
      error: { code: "workspace_limit", message: "You've created 3 teams, the most allowed" },
    });
    expect(await organizationsOf(ada)).toHaveLength(3);
    const answer = await request("/api/workspaces", { cookie: ada.token });
    const { setup } = choices.parse(await answer.json());
    expect(setup).toMatchObject({ canCreate: false, atLimit: true });
    expect(setup.open.map(({ name }) => name).toSorted()).toEqual([
      "first-co",
      "second-co",
      "third-co",
    ]);

    const other = await createWorkspace(person(), { name: "Copy", slug: "first-co" });
    expect(await other.json()).toMatchObject({ error: { code: "slug_taken" } });
  });
});
