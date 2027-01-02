import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";
import { sampleInbox } from "@/lib/demo/sample-inbox";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  inbox: sampleInbox(c.req.query("agent"), c.req.query("message"), c.req.query("q")),
}));
