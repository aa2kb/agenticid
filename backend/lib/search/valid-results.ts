import type { ItemContext } from "../items/context";
import { resolveGroup } from "../items/resolve-group";
import { searchBackend } from "./backend";
import type { Candidate } from "./candidate";
import { liveTexts } from "./live-texts";
import { openCandidate } from "./open-candidate";
import type { Scope } from "./scope";
import type { SearchResult } from "./search-page";

/** How many matches are opened at the same time. */
const GROUP = 8;

type Asked = { scope: Scope; query: string; offset: number; limit: number };

/** One page of matches that the asker may open now, and where the next page starts (null on the last one). */
export async function validResults(
  ctx: ItemContext,
  candidates: Candidate[],
  { scope, query, offset, limit }: Asked,
): Promise<{ results: SearchResult[]; next: number | null }> {
  const backend = await searchBackend(ctx.workspaceId);
  const valid: { at: number; result: SearchResult }[] = [];
  for (
    let position = offset;
    position < candidates.length && valid.length <= limit;
    position += GROUP
  ) {
    const group = candidates.slice(position, position + GROUP);
    const live = await liveTexts(group, backend);
    const resolve = resolveGroup(
      ctx,
      group.map((candidate) => candidate.ref),
    );
    const opening = { scope, query, live, resolve };
    const opened = await Promise.all(
      group.map(async (candidate) => openCandidate(opening, candidate)),
    );
    valid.push(...opened.flatMap((result, i) => (result ? [{ at: position + i, result }] : [])));
  }
  return {
    results: valid.slice(0, limit).map(({ result }) => result),
    next: valid[limit]?.at ?? null,
  };
}
