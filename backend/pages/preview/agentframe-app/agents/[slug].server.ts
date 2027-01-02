import { defineHandler } from "void";
import type { InferProps } from "void";

import { PREVIEW_CONSOLE } from "@/lib/demo/preview";
import { sampleAgent } from "@/lib/demo/sample-agent";

export type Props = InferProps<typeof loader>;

// Sample keys: one active, one revoked, so the API keys panel shows both states.
const KEYS = [
  {
    id: "key_1",
    prefix: "aid_live_7Hq2",
    scopes: ["mail"],
    createdAt: "2026-12-01T09:00:00.000Z",
    lastUsedAt: "2026-12-12T07:30:00.000Z",
    revokedAt: null,
  },
  {
    id: "key_2",
    prefix: "aid_live_Zk90",
    scopes: ["mail"],
    createdAt: "2026-11-02T09:00:00.000Z",
    lastUsedAt: null,
    revokedAt: "2026-11-20T09:00:00.000Z",
  },
];

export const loader = defineHandler((c) => ({
  console: PREVIEW_CONSOLE,
  ...sampleAgent(c.req.param("slug") ?? ""),
  keys: KEYS,
}));
