import { workspaceBranding as brands } from "@schema";
import { eq, sql } from "void/db";

import { APP_URL } from "@/lib/brand";
import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { forbidden } from "../api/forbidden";
import { ApiProblem } from "../api/problem";
import type { Caller } from "../teams/caller";
import { logoBytes } from "./logo";

const defaults = {
  publicHeader: true,
  customColors: false,
  accent: "#2563eb",
  headerBackground: "#18181b",
  headerText: "#ffffff",
};
type Colors = Pick<typeof defaults, "accent" | "headerText" | "headerBackground">;
type Settings = Colors & { publicHeader: boolean; logo: string | null };
type Patch = { [K in keyof Settings]?: Settings[K] | undefined };

function luminance(hex: string): number {
  const channel = (i: number): number => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
}

const read = async (id: string) =>
  (
    await db
      .select({
        publicHeader: brands.publicHeader,
        customColors: brands.customColors,
        accent: brands.accent,
        headerBackground: brands.headerBackground,
        headerText: brands.headerText,
        logoToken: brands.logoToken,
        revision: brands.revision,
      })
      .from(brands)
      .where(eq(brands.workspaceId, id))
      .limit(1)
  )[0];

export async function publicBrand(workspaceId: string) {
  const row = await read(workspaceId);
  if (!row) return { ...defaults, logoUrl: null };
  const { logoToken, revision: _revision, ...display } = row;
  return { ...display, logoUrl: logoToken ? `${APP_URL}/v1/workspace/logo/${logoToken}` : null };
}

export async function branding(caller: Caller) {
  return { ...(await publicBrand(caller.workspaceId)), canEdit: Boolean(caller.keyAdmin) };
}

export async function updateBrand(caller: Caller, input: Patch) {
  if (!caller.keyAdmin) throw forbidden();
  const { logo, ...patch } = input;
  if (logo !== undefined && logo !== null) logoBytes(logo);
  const { workspaceId } = caller;
  const before = await read(workspaceId);
  const current = { ...defaults, ...before };
  const a = luminance(patch.headerBackground ?? current.headerBackground);
  const b = luminance(patch.headerText ?? current.headerText);
  if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) < 4.5) {
    throw new ApiProblem(
      400,
      "low_contrast",
      "Header text needs a contrast ratio of at least 4.5 to 1",
    );
  }
  const revision = crypto.randomUUID();
  const fields = {
    ...patch,
    revision,
    ...(patch.accent || patch.headerBackground || patch.headerText ? { customColors: true } : {}),
    ...(logo === undefined ? {} : { logo, logoToken: logo ? crypto.randomUUID() : null }),
  };
  try {
    // A stale revision would invalidate the contrast check. The NOT NULL constraint aborts both writes.
    const save = before
      ? db
          .update(brands)
          .set({
            ...fields,
            revision: sql`CASE WHEN ${brands.revision} = ${before.revision} THEN ${revision} END`,
          })
          .where(eq(brands.workspaceId, workspaceId))
      : db.insert(brands).values({ workspaceId, ...fields });
    await atomic([
      save,
      auditEntry(caller, "workspace.branding_changed", "workspace", workspaceId),
    ]);
  } catch (error) {
    if ((await read(workspaceId))?.revision !== before?.revision) {
      throw new ApiProblem(409, "branding_changed", "Reload the current branding and try again");
    }
    throw error;
  }
  return branding(caller);
}
