import { ApiProblemError } from "../api/problem";
import type { Actor } from "../keys/actor";
import { senderOf } from "./sender-of";
import type { Sender } from "./sender-of";

/** The agent's sender. Refuses while its mailbox has no route yet (503) and when the mailbox is disabled (409). */
export async function requireActiveSender(actor: Actor): Promise<Sender> {
  const sender = await senderOf(actor);
  if (sender.status === "pending") {
    throw new ApiProblemError(
      503,
      "mail_routing_unavailable",
      "Mailbox routing is being restored. Retry shortly.",
    );
  }
  if (sender.status !== "active") {
    throw new ApiProblemError(409, "mailbox_disabled", "This mailbox is disabled");
  }
  return sender;
}
