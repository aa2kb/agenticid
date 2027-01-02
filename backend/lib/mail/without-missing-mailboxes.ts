import { MAIL_DOMAIN } from "@/lib/brand";

import type { Outgoing } from "./outgoing";
import { findRecipient } from "./recipients";

export type Rejected = { address: string; code: string };

/** Why an address of our own domain is refused: no active mailbox answers to it (unknown, disabled or suspended, not told apart). */
const NOT_AVAILABLE = "recipient_not_available";

const normalized = (address: string): string => address.trim().toLowerCase();
const isOurs = (address: string): boolean => normalized(address).endsWith(`@${MAIL_DOMAIN}`);

async function missingMailboxes(addresses: readonly string[]): Promise<ReadonlySet<string>> {
  const missing = new Set<string>();
  const ours = addresses.filter((address) => isOurs(address));
  for (const address of new Set(ours.map((one) => normalized(one)))) {
    if (!(await findRecipient(address))) missing.add(address);
  }
  return missing;
}

/**
 * Our own domain is the one place the answer is known before sending: Email Service accepts mail for any address of it,
 * and the mail would be dropped later without a word. Those addresses are taken out and named in `missing`.
 */
export async function withoutMissingMailboxes(
  out: Outgoing,
): Promise<{ out: Outgoing; missing: Rejected[] }> {
  const missing = await missingMailboxes([...out.to, ...out.cc, ...out.bcc]);
  const existing = (list: string[]): string[] =>
    list.filter((address) => !missing.has(normalized(address)));
  return {
    out: { ...out, to: existing(out.to), cc: existing(out.cc), bcc: existing(out.bcc) },
    missing: [...missing].map((address) => ({ address, code: NOT_AVAILABLE })),
  };
}
