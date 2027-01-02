import { MAIL_DOMAIN } from "@/lib/brand";

import type { MailboxRow } from "./select-mailboxes";

/** True for a mailbox that should receive mail: not disabled, with an address of our domain. */
export const needsRoute = ({ status, address }: MailboxRow): boolean =>
  status !== "disabled" && address.endsWith(`@${MAIL_DOMAIN}`);
