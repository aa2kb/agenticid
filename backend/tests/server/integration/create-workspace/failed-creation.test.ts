import "./setup";
import { describe, expect, it, vi } from "vitest";
import { db } from "void/db";

import { request } from "../../../support/app";
import { deferred } from "../../../support/deferred";
import { clerkDouble } from "./clerk-double";
import { createWorkspace, organizationsOf, person, workspaceRows } from "./founder";

/** Holds the next two creations inside Clerk, so both have passed the check before either writes. */
function holdTwoCreations(): void {
  const createOrganization = clerkDouble.createOrganization.getMockImplementation()!;
  const both = deferred();
  let waiting = 0;
  const held: typeof createOrganization = async (input) => {
    waiting += 1;
    if (waiting === 2) both.resolve();
    await both.promise;
    return createOrganization(input);
  };
  clerkDouble.createOrganization.mockImplementationOnce(held).mockImplementationOnce(held);
}

describe("POST /api/workspaces", () => {
  it("keeps one workspace and one organization when two requests race for an address", async () => {
    const ada = person();
    holdTwoCreations();
    const results = await Promise.all([
      createWorkspace(ada, { name: "Tab one", slug: "tab-co" }),
      createWorkspace(ada, { name: "Tab two", slug: "tab-co" }),
    ]);
    expect(results.map(({ status }) => status).toSorted((one, other) => one - other)).toEqual([
      201, 409,
    ]);
    expect((await workspaceRows()).filter(({ slug }) => slug === "tab-co")).toHaveLength(1);
    expect(await organizationsOf(ada)).toHaveLength(1);
    expect(clerkDouble.deleteOrganization).toHaveBeenCalledTimes(1);
  });

  it("deletes the new organization when the rows cannot be written", async () => {
    const before = await workspaceRows();
    const signed = person();
    expect((await request("/api/me", { cookie: signed.token })).status).toBe(200);
    const batch = vi.spyOn(db, "transaction").mockRejectedValueOnce(new Error("Database is down"));
    const res = await createWorkspace(signed, { name: "Broken", slug: "broken-co" });
    batch.mockRestore();
    expect(res.status).toBe(500);
    expect(clerkDouble.deleteOrganization).toHaveBeenCalledTimes(1);
    expect(await organizationsOf(signed)).toEqual([]);
    expect(await workspaceRows()).toHaveLength(before.length);
  });

  it("keeps the organization when the rows were written but the answer was lost", async () => {
    const signed = person();
    expect((await request("/api/me", { cookie: signed.token })).status).toBe(200);
    const write = db.transaction.bind(db);
    const batch = vi.spyOn(db, "transaction").mockImplementationOnce(async (queries) => {
      await write(queries);
      throw new Error("connection lost");
    });
    const res = await createWorkspace(signed, { name: "Lost Answer", slug: "lost-answer" });
    batch.mockRestore();
    expect(res.status).toBe(201);
    expect(clerkDouble.deleteOrganization).not.toHaveBeenCalled();
  });

  it("writes nothing when Clerk refuses", async () => {
    clerkDouble.createOrganization.mockRejectedValueOnce(new Error("organizations are off"));
    const before = (await workspaceRows()).length;
    const res = await createWorkspace(person(), { name: "Nope", slug: "nope-co" });
    expect(res.status).toBe(502);
    expect(await workspaceRows()).toHaveLength(before);
  });
});
