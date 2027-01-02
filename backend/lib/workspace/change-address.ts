import { workspaceAddressChanges as changes } from "@schema";

import { db } from "@/server/database";
import { atomic } from "@/server/transaction";

import { auditEntry } from "../agents/audit-entry";
import { forbidden } from "../api/forbidden";
import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";
import { prepareRename } from "../mail/prepare-rename";
import type { Caller } from "../teams/caller";
import { address } from "./address";
import type { WorkspaceAddress } from "./address";
import { availability } from "./availability";

/** The address the admin saw, the one they want and their explicit confirmation. */
export type AddressChange = { slug: string; currentSlug: string; confirm: true };

/** The answer while the last change is too recent, with the time the next one is allowed. */
export type AddressCooldown = {
  nextAllowedAt: string;
  serverTime: string;
  error: { code: string; message: string };
};

/** Refuses a change that may not happen; the cooldown is an answer with its own deadline, null means go ahead. */
async function changeRefusal(
  caller: Caller,
  input: AddressChange,
): Promise<AddressCooldown | null> {
  const { nextAllowedAt, serverTime, slug } = await address(caller);
  if (nextAllowedAt) {
    const message = `Next address change allowed at ${nextAllowedAt}`;
    return { nextAllowedAt, serverTime, error: { code: "address_cooldown", message } };
  }
  if (input.currentSlug !== slug) {
    throw new ApiProblemError(
      409,
      "address_changed",
      "Review the current address and confirm again",
    );
  }
  const { reason } = await availability(input.slug);
  if (reason === "That address is taken") throw new ApiProblemError(409, "slug_taken", reason);
  if (reason) throw new ApiProblemError(400, "invalid_slug", reason);
  return null;
}

/** Records the new address and the audit entry together. */
async function storeAddress(caller: Caller, input: AddressChange): Promise<void> {
  const { workspaceId } = caller;
  const at = new Date();
  // A trigger checks the old address and deadline again inside the write transaction.
  await atomic([
    db
      .insert(changes)
      .values({ previous: input.currentSlug, workspaceId, slug: input.slug, changedAt: at }),
    auditEntry(caller, "workspace.address_changed", "workspace", workspaceId, at),
  ]);
}

/** Moves the workspace and every mailbox in it to a new address. Admins only, once a day. */
export async function changeAddress(
  caller: Caller,
  input: AddressChange,
): Promise<WorkspaceAddress | AddressCooldown> {
  if (!caller.keyAdmin) throw forbidden();
  const cooldown = await changeRefusal(caller, input);
  if (cooldown) return cooldown;
  const retire = await prepareRename(caller.workspaceId, input.slug);
  try {
    await storeAddress(caller, input);
  } catch (error) {
    const raced = await changeRefusal(caller, input);
    if (raced) return raced;
    throw error;
  }
  await retire?.().catch(logFailure("Old mailbox rules awaiting cleanup"));
  return address(caller);
}
