import { z } from "@hono/zod-openapi";

import type { AiSearchBinding } from "@/server/search/ai-search-binding";

/** Simulate recorded Cloudflare operations, including failed searches. */
export function fake(): {
  created: Record<string, unknown>[];
  searches: { instance_ids: string[]; kind?: string | undefined }[];
  binding: AiSearchBinding;
  fail: () => boolean;
} {
  const created: Record<string, unknown>[] = [];
  const searches: { instance_ids: string[]; kind?: string | undefined }[] = [];
  let failing = false;
  const binding: AiSearchBinding = {
    create: async (options) => {
      created.push(options);
    },
    get: () => ({ update: async () => {}, jobs: { create: async () => {} } }),
    search: async (options) => {
      if (failing) throw new Error("boom");
      const optionsForSearch = z
        .object({
          instance_ids: z.array(z.string()),
          retrieval: z.object({ filters: z.object({ kind: z.string() }).optional() }),
        })
        .parse(options.ai_search_options);

      searches.push({
        instance_ids: optionsForSearch.instance_ids,
        kind: optionsForSearch.retrieval.filters?.kind,
      });
      return {
        chunks: [
          {
            instance_id: optionsForSearch.instance_ids[0] ?? "",
            score: 0.9,
            text: "# Quarterly report\n\n- **kind:** task\n\nbody",
            item: {
              key: "task__tk_1.md",
              timestamp: 1_700_000_000_000,
              metadata: { kind: "task" },
            },
          },
        ],
      };
    },
  };
  return { binding, created, searches, fail: () => (failing = true) };
}
