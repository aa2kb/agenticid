import { workspaceBranding } from "@schema";
import { describe, expect, it, vi } from "vitest";
import { db, eq } from "void/db";

import { seededAdmin } from "../../tests/support/seeded-admin";
import { publicBrand } from "./branding";
import { storedBranding } from "./stored-branding";
import { updateBranding } from "./update-branding";

vi.mock("void/db", async () => (await import("../../tests/support/test-db")).voidDbMock());
vi.mock("void/env", async () => (await import("../../tests/support/clerk")).voidEnvMock());
vi.mock("./stored-branding", { spy: true });

describe("updateBranding", () => {
  it("refuses a caller who is not an admin, and stores nothing", async () => {
    const admin = await seededAdmin();
    await expect(
      updateBranding({ ...admin, keyAdmin: false }, { publicHeader: false }),
    ).rejects.toMatchObject({ status: 403 });
    expect(await storedBranding(admin.workspaceId)).toBeUndefined();
  });

  it("refuses header text that cannot be read on the background already saved", async () => {
    const admin = await seededAdmin();
    await updateBranding(admin, { headerBackground: "#ffffff", headerText: "#000000" });
    await expect(updateBranding(admin, { headerText: "#eeeeee" })).rejects.toMatchObject({
      status: 400,
      code: "low_contrast",
    });
    expect(await publicBrand(admin.workspaceId)).toMatchObject({ headerText: "#000000" });
  });

  it("refuses a change that was checked against branding someone else has replaced", async () => {
    const admin = await seededAdmin();
    await updateBranding(admin, { accent: "#112233" });
    const stale = await storedBranding(admin.workspaceId);
    await updateBranding(admin, { headerBackground: "#000000" });
    vi.mocked(storedBranding).mockResolvedValueOnce(stale);
    await expect(updateBranding(admin, { accent: "#445566" })).rejects.toMatchObject({
      status: 409,
      code: "branding_changed",
    });
    const rows = await db
      .select({ accent: workspaceBranding.accent })
      .from(workspaceBranding)
      .where(eq(workspaceBranding.workspaceId, admin.workspaceId));
    expect(rows).toEqual([{ accent: "#112233" }]);
  });
});
