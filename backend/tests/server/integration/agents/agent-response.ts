import { z } from "zod";

import { agent, apiKey, directoryEntry, errorBody } from "@/server/api/schemas";

const entry = directoryEntry.loose();

/** Keep all directory fields visible to privacy checks, including unexpected ones. */
export const response = {
  created: z.object({ agent }),
  colleague: z.object({ agent: entry }),
  directory: z.object({ agents: z.array(entry) }),
  issued: z.object({ key: z.string(), apiKey }),
  keys: z.object({ apiKeys: z.array(apiKey) }),
  revoked: z.object({ apiKey }),
  error: errorBody,
} as const;
