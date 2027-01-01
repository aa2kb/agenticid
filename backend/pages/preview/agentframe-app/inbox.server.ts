import { defineHandler } from "void";
import type { InferProps } from "void";

import { sampleInbox } from "@/lib/demo/data";
import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  inbox: sampleInbox(c.req.query("agent"), c.req.query("message"), c.req.query("q")),
}));
