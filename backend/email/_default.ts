/** Inbound mail for every recipient (docs/inbound-mail.md). Thin: the logic is in backend/lib/mail. */
import { defineEmail } from "void/email";

import { ingestRawMessage } from "../lib/mail/ingest";
import { MAILBOX_FULL_REASON } from "../lib/mail/limits";

/** One reason for unknown, suspended and disabled recipients, so senders cannot probe which addresses exist. */
export const REJECT_REASON = "550 5.1.1 Recipient not available";

export default defineEmail(async (message) => {
  const result = await ingestRawMessage(message, async () =>
    new Response(message.raw).arrayBuffer(),
  );
  if (!result.accepted) {
    message.setReject(result.reason === "mailbox_full" ? MAILBOX_FULL_REASON : REJECT_REASON);
  }
});
