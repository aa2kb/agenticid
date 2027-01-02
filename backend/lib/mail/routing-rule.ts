import { z } from "zod";

const text = z.string().nullish();
const matcher = z.object({ type: z.string(), field: text, value: text });
const action = z.object({ type: z.string(), value: z.array(z.string()).nullish() });

/** A rule of the mail provider, as it lists and answers them. */
export const routingRule = z.object({
  id: text.transform((id) => id ?? ""),
  name: text.transform((name) => name ?? ""),
  enabled: z
    .boolean()
    .nullish()
    .transform((enabled) => enabled ?? false),
  matchers: z.array(matcher),
  actions: z.array(action),
});

export type Rule = z.output<typeof routingRule>;

/** A mailbox and the address that should reach it. */
export type Box = { id: string; address: string };
