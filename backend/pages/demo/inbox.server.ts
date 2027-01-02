import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_CONSOLE } from "@/lib/demo/data";
import { sampleInbox } from "@/lib/demo/sample-inbox";

export type Props = InferProps<typeof loader>;

/** Public sample inbox: no sign-in, no database. */
export const loader = defineHandler((c) => {
  const inbox = sampleInbox(c.req.query("agent"), c.req.query("message"), c.req.query("q"));
  return { console: SAMPLE_CONSOLE, inbox };
});
