import { workspaceBranding as brands } from "@schema";
import { eq } from "void/db";

import { db } from "@/server/database";

/** The branding a workspace saved, without the logo itself. */
export type StoredBranding = Pick<
  typeof brands.$inferSelect,
  | "publicHeader"
  | "customColors"
  | "accent"
  | "headerBackground"
  | "headerText"
  | "logoToken"
  | "revision"
>;

/** Reads the saved branding of a workspace; undefined when it still uses the defaults. */
export async function storedBranding(workspaceId: string): Promise<StoredBranding | undefined> {
  const [row] = await db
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
    .where(eq(brands.workspaceId, workspaceId))
    .limit(1);
  return row;
}
