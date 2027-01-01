import type { OperationAnswer } from "../api/operation-input";
import { writePeople } from "../output/write-people";

/** Says that a message was sent, to whom, and which addresses did not accept it. */
export function describeSent({
  message,
  rejected,
}: OperationAnswer<"POST /v1/me/messages">): string {
  const copies = message.cc.length > 0 ? ` (cc ${writePeople(message.cc)})` : "";
  const refused = rejected.map(({ address, code }) => `${address} (${code})`).join(", ");
  const note = refused === "" ? "" : `Not accepted: ${refused}\n`;
  return `Sent ${message.id} to ${writePeople(message.to)}${copies}\nThread ${message.threadId}\n${note}`;
}
