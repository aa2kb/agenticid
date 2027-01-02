import { z } from "zod";

import { ApiProblemError } from "../api/problem";
import { MAX_RECIPIENTS } from "./limits";
import type { MailRow } from "./select-own";

type Asked = { replyAll: boolean; sender: string };

const storedList = z.array(z.object({ address: z.string() }));

/** A list that cannot be read stops the reply: it must not go out to fewer people than the message names. */
const addressesOf = (json: string): string[] =>
  storedList.parse(JSON.parse(json)).map(({ address }) => address);

/** Received mail is answered to its sender, sent mail to the people it was sent to. */
function namedOn(
  original: MailRow,
  { replyAll }: Pick<Asked, "replyAll">,
): { to: string[]; cc: string[] } {
  if (original.direction === "out") {
    return { to: addressesOf(original.toJson), cc: addressesOf(original.ccJson) };
  }
  const others = replyAll ? [...addressesOf(original.toJson), ...addressesOf(original.ccJson)] : [];
  return { to: [original.fromAddress], cc: others };
}

/** Who a reply goes to: each address once, never the agent itself. Refuses nobody, and too many. */
export function replyRecipients(
  original: MailRow,
  { replyAll, sender }: Asked,
): { to: string[]; cc: string[] } {
  const named = namedOn(original, { replyAll });
  const mine = sender.toLowerCase();
  const others = (list: string[]): string[] =>
    [...new Set(list.map((address) => address.toLowerCase()))].filter(
      (address) => address !== mine,
    );
  const to = others(named.to);
  const cc = others(named.cc).filter((address) => !to.includes(address));
  if (to.length === 0) {
    throw new ApiProblemError(400, "invalid_request", "There is nobody to answer on this message");
  }
  if (to.length + cc.length > MAX_RECIPIENTS) {
    throw new ApiProblemError(
      400,
      "invalid_request",
      `At most ${MAX_RECIPIENTS} recipients in all`,
    );
  }
  return { to, cc };
}
