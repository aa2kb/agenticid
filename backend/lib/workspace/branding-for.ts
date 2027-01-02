import type { Caller } from "../teams/caller";
import { publicBrand } from "./branding";
import type { PublicBrand } from "./branding";

/** The branding of the caller's workspace, and whether the caller may change it. */
export async function brandingFor(caller: Caller): Promise<PublicBrand & { canEdit: boolean }> {
  return { ...(await publicBrand(caller.workspaceId)), canEdit: Boolean(caller.keyAdmin) };
}
