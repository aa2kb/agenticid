import { z } from "zod";

import { mailDetail, mailList, sentMail, threadList } from "@/server/api/mail-schemas";

/** Check each accessed result against the corresponding endpoint contract. */
export const results = {
  sent: sentMail.extend({ rejected: z.array(z.unknown()) }),
  detail: sentMail,
  list: mailList,
  thread: z.object({ thread: z.object({ messages: z.array(mailDetail) }) }),
  threads: threadList,
  identity: z.object({ agent: z.object({ role: z.string() }), scopes: z.array(z.string()) }),
  keys: z.object({ apiKeys: z.array(z.unknown()) }),
} as const;
