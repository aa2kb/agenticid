import { logger } from "void/log";

import { ApiProblemError } from "../api/problem";
import { logFailure } from "../log-failure";
import type { AiSearchBinding, AiSearchResponse } from "./ai-search-binding";
import { MAX_INSTANCES_PER_REQUEST, MAX_RESULTS_PER_REQUEST } from "./types";
import type { RawHit, SearchInput } from "./types";

/**
 * The least similarity a chunk needs to be returned (Cloudflare's default). Measured 2026-12-16 on seven synthetic PDFs: the right
 * document scored 0.44 to 0.66 for questions that used other words, and one unrelated question scored up to 0.46. A stricter
 * threshold hid most right answers. Tune it against real workspaces.
 */
const MATCH_THRESHOLD = 0.4;

const unavailable = (): ApiProblemError =>
  new ApiProblemError(503, "search_unavailable", "Search is not available right now. Try again");

const ask = async (binding: AiSearchBinding, input: SearchInput): Promise<AiSearchResponse> =>
  binding.search({
    query: input.query,
    ai_search_options: {
      instance_ids: input.instances,
      retrieval: {
        retrieval_type: "hybrid",
        match_threshold: MATCH_THRESHOLD,
        max_num_results: Math.min(input.limit, MAX_RESULTS_PER_REQUEST),
        ...(input.kind ? { filters: { kind: input.kind } } : {}),
      },
    },
  });

function hitsOf({ chunks = [] }: AiSearchResponse): RawHit[] {
  return chunks.flatMap(({ instance_id: instance, item, score = 0, text = "" }) => {
    if (!instance || !item?.key) return [];
    const metadata = Object.fromEntries(
      Object.entries(item.metadata ?? {}).map(([name, value]) => [name, String(value)]),
    );
    const at = typeof item.timestamp === "number" ? item.timestamp : null;
    return [{ instance, key: item.key, score, text, at, metadata }];
  });
}

/** One native search request. An instance that fails is left out as long as another one answers. */
export async function nativeHits(binding: AiSearchBinding, input: SearchInput): Promise<RawHit[]> {
  if (input.instances.length > MAX_INSTANCES_PER_REQUEST) {
    throw new Error(`A search names at most ${MAX_INSTANCES_PER_REQUEST} instances`);
  }
  const answer = await ask(binding, input).catch(logFailure("AI Search failed", "error"));
  if (!answer) throw unavailable();
  const failures = answer.errors?.length ?? 0;
  if (failures > 0 && (answer.chunks ?? []).length === 0) {
    logger.error("AI Search answered with errors", { failures });
    throw unavailable();
  }
  return hitsOf(answer);
}
