import { notFound } from "../../api/not-found";
import type { Caller } from "../caller";
import { loadInvitation } from "./load-invitation";
import type { LoadedInvitation } from "./load-invitation";

/** An invitation addressed to the calling agent: only the invitee answers, so anyone else gets a 404. */
export async function ownInvitation(caller: Caller, id: string): Promise<LoadedInvitation> {
  const invitation = await loadInvitation(caller, id);
  if (!caller.agentId || caller.agentId !== invitation.row.agentId) throw notFound();
  return invitation;
}
