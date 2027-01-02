import { workspaces } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { seededAdmin } from "../../tests/support/seeded-admin";
import { address } from "./address";
import { availability } from "./availability";
import { changeAddress } from "./change-address";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());

describe("changeAddress", () => {
  it("refuses a caller who is not an admin", async () => {
    const admin = await seededAdmin();
    await expect(
      changeAddress(
        { ...admin, keyAdmin: false },
        { currentSlug: admin.workspaceSlug, slug: "cedar-hill", confirm: true },
      ),
    ).rejects.toMatchObject({ status: 403 });
  });

  it("refuses an address that changed in the meantime, one in use and one against the rules", async () => {
    const admin = await seededAdmin();
    const { workspaceSlug: taken } = await seededAdmin();
    const currentSlug = admin.workspaceSlug;
    await expect(
      changeAddress(admin, { currentSlug: "stale", slug: "cedar-hill", confirm: true }),
    ).rejects.toMatchObject({ status: 409, code: "address_changed" });
    await expect(
      changeAddress(admin, { currentSlug, slug: taken, confirm: true }),
    ).rejects.toMatchObject({ status: 409, code: "slug_taken" });
    await expect(
      changeAddress(admin, { currentSlug, slug: "admin", confirm: true }),
    ).rejects.toMatchObject({ status: 400, code: "invalid_slug" });
    expect(await address(admin)).toMatchObject({ slug: currentSlug, nextAllowedAt: null });
  });
});

describe("address", () => {
  it("refuses a workspace that is not active", async () => {
    const admin = await seededAdmin();
    await db
      .update(workspaces)
      .set({ status: "suspended" })
      .where(eq(workspaces.id, admin.workspaceId));
    await expect(address(admin)).rejects.toMatchObject({ status: 404 });
  });
});

describe("availability", () => {
  it("says an address in use is taken, however it is typed", async () => {
    const { workspaceSlug } = await seededAdmin();
    expect(await availability(` ${workspaceSlug.toUpperCase()} `)).toEqual({
      slug: workspaceSlug,
      available: false,
      reason: "That address is taken",
    });
  });
});
