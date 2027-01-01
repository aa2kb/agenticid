import { defineHandler } from "void";
import type { InferProps } from "void";

import { SAMPLE_AGENTS } from "@/lib/demo/data";
import { PREVIEW_CONSOLE } from "@/lib/demo/preview";

export type Props = InferProps<typeof loader>;

export const loader = defineHandler((c) => {
  const { team, view, q } = c.req.query();
  return {
    console: PREVIEW_CONSOLE,
    agents: SAMPLE_AGENTS,
    creation: { allowed: true, suffix: ".sample@mail.agenticid.cloud" },
    initial: {
      team: team || null,
      view: view === "list" ? ("list" as const) : ("cards" as const),
      q: q ?? "",
    },
  };
});
