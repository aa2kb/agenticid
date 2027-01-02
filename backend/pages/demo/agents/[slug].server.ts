import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_CONSOLE } from "@/lib/demo/data";
import { sampleAgent } from "@/lib/demo/sample-agent";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: SAMPLE_CONSOLE,
  ...sampleAgent(c.req.param("slug") ?? ""),
}));
