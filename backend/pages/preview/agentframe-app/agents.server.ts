import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_AGENTS } from "@/lib/demo/data";
import { PREVIEW_CONSOLE } from "@/lib/demo/preview";
import { agentsStart } from "@/server/page-start/agents-start";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  agents: SAMPLE_AGENTS,
  creation: { allowed: true, suffix: ".sample@mail.agenticid.cloud" },
  initial: agentsStart(c.req.query()),
}));
