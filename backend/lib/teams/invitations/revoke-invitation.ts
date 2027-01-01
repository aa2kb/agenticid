import type { Caller } from "../caller";
import { requireRole } from "../require-role";
import { closeInvitation } from "./close-invitation";
import { closedProblem } from "./closed-problem";
import { getInvitation } from "./get-invitation";
import type { InvitationInfo } from "./invitation-info";
import { loadInvitation } from "./load-invitation";

/** The team's Owner or Manager, or a workspace admin, withdraws a pending invitation. */
export async function revokeInvitation(caller: Caller, id: string): Promise<InvitationInfo> {
  const { row, info, standing } = await loadInvitation(caller, id);
  requireRole(
    standing,
    ["owner", "manager"],
    "Only the owner, a manager or a workspace admin can revoke an invitation",
  );
  if (info.status === "revoked") return info;
  if (info.status !== "pending") throw closedProblem(info.status);
  await closeInvitation(caller, row, { status: "revoked", at: new Date() });
  return getInvitation(caller, id);
}
