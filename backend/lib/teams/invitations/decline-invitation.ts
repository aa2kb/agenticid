import type { Caller } from "../caller";
import { closeInvitation } from "./close-invitation";
import { closedProblem } from "./closed-problem";
import { getInvitation } from "./get-invitation";
import type { InvitationInfo } from "./invitation-info";
import { ownInvitation } from "./own-invitation";

/** The invitee says no; declining twice returns the declined invitation. */
export async function declineInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { row, info } = await ownInvitation(caller, id);
  if (info.status === "declined") return info;
  if (info.status !== "pending") throw closedProblem(info.status);
  await closeInvitation(caller, row, { status: "declined", at: new Date() });
  return getInvitation(caller, id);
}
