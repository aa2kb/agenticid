import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_CONSOLE, sampleAgent } from "@/lib/demo/data";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: SAMPLE_CONSOLE,
  ...sampleAgent(c.req.param("slug") ?? ""),
}));
