import { APP_URL } from "@/lib/brand";

import { storedBranding } from "./stored-branding";

/** The header and colours of a workspace that never changed them. */
export const DEFAULT_BRANDING = {
  publicHeader: true,
  customColors: false,
  accent: "#2563eb",
  headerBackground: "#18181b",
  headerText: "#ffffff",
};

/** What everything a workspace publishes shows: its header, colours and logo. */
export type PublicBrand = typeof DEFAULT_BRANDING & { logoUrl: string | null };

/** The branding of a workspace as visitors see it, with the defaults where it saved nothing. */
export async function publicBrand(workspaceId: string): Promise<PublicBrand> {
  const row = await storedBranding(workspaceId);
  if (!row) return { ...DEFAULT_BRANDING, logoUrl: null };
  const { logoToken, revision: _revision, ...display } = row;
  return { ...display, logoUrl: logoToken ? `${APP_URL}/v1/workspace/logo/${logoToken}` : null };
}
