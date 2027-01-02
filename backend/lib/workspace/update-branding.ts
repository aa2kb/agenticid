import { workspaceBranding as brands } from "@schema";
import { eq, sql } from "void/db";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { forbidden } from "../api/forbidden";
import { ApiProblemError } from "../api/problem";
import type { Caller } from "../teams/caller";
import { DEFAULT_BRANDING } from "./branding";
import type { PublicBrand } from "./branding";
import { brandingFor } from "./branding-for";
import { contrastRatio } from "./contrast-ratio";
import { logoBytes } from "./logo";
import { storedBranding } from "./stored-branding";
import type { StoredBranding } from "./stored-branding";

const MIN_CONTRAST = 4.5;

type Colors = { accent: string; headerText: string; headerBackground: string };
type Settings = Colors & { publicHeader: boolean; logo: string | null };
/** The settings to change; one left out stays as it is, and a null logo goes back to the default. */
export type BrandingPatch = { [Name in keyof Settings]?: Settings[Name] | undefined };
type Fields = Partial<typeof brands.$inferInsert> & { revision: string };

/** Refuses a header whose text would be hard to read on its background. */
function requireContrast(patch: BrandingPatch, before: StoredBranding | undefined): void {
  const current = before ?? DEFAULT_BRANDING;
  const background = patch.headerBackground ?? current.headerBackground;
  const text = patch.headerText ?? current.headerText;
  if (contrastRatio(background, text) >= MIN_CONTRAST) return;
  throw new ApiProblemError(
    400,
    "low_contrast",
    "Header text needs a contrast ratio of at least 4.5 to 1",
  );
}

/** The columns a change writes. A new logo gets a new link, so the old one stops working. */
function changedFields({ logo, ...patch }: BrandingPatch): Fields {
  const recolored = [patch.accent, patch.headerBackground, patch.headerText].some(Boolean);
  return {
    ...patch,
    revision: crypto.randomUUID(),
    ...(recolored ? { customColors: true } : {}),
    ...(logo === undefined ? {} : { logo, logoToken: logo ? crypto.randomUUID() : null }),
  };
}

/** Saves the change on top of the revision that was checked, with its audit entry. */
async function storeBranding(
  caller: Caller,
  fields: Fields,
  before: StoredBranding | undefined,
): Promise<void> {
  const { workspaceId } = caller;
  // A stale revision would invalidate the contrast check. The NOT NULL constraint aborts both writes.
  const save = before
    ? db
        .update(brands)
        .set({
          ...fields,
          revision: sql`CASE WHEN ${brands.revision} = ${before.revision} THEN ${fields.revision} END`,
        })
        .where(eq(brands.workspaceId, workspaceId))
    : db.insert(brands).values({ workspaceId, ...fields });
  await atomic([save, auditEntry(caller, "workspace.branding_changed", "workspace", workspaceId)]);
}

/** Changes the header, colours or logo of the caller's workspace. Admins only. */
export async function updateBranding(
  caller: Caller,
  input: BrandingPatch,
): Promise<PublicBrand & { canEdit: boolean }> {
  if (!caller.keyAdmin) throw forbidden();
  if (typeof input.logo === "string") logoBytes(input.logo);
  const before = await storedBranding(caller.workspaceId);
  requireContrast(input, before);
  try {
    await storeBranding(caller, changedFields(input), before);
  } catch (error) {
    const now = await storedBranding(caller.workspaceId);
    if (now?.revision !== before?.revision) {
      throw new ApiProblemError(
        409,
        "branding_changed",
        "Reload the current branding and try again",
      );
    }
    throw error;
  }
  return brandingFor(caller);
}
