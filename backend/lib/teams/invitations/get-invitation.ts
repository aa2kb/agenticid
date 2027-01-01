import type { Caller } from "../caller";
import type { InvitationInfo } from "./invitation-info";
import { loadInvitation } from "./load-invitation";

/** One invitation the caller may see. */
export async function getInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { info } = await loadInvitation(caller, id);
  return info;
}
