import { searchBackend } from "./backend";
import type { Candidate } from "./candidate";
import { hitCandidate } from "./hit-candidate";
import type { IndexRow } from "./index-row";
import { isServed } from "./is-served";
import { literalLookup } from "./literal-lookup";
import { nameMatches } from "./name-matches";
import { nativeSearch } from "./native-search";
import { rankCandidates } from "./rank-candidates";
import type { Scope } from "./scope";
import { searchBatches } from "./search-batches";
import type { RawHit, SearchBackend } from "./types";
import { verifiedSections } from "./verified-sections";

type Asked = { workspaceId: string; scope: Scope; query: string };

async function passages(
  { workspaceId, query }: Asked,
  hits: RawHit[],
  from: { rows: readonly IndexRow[]; backend: SearchBackend },
): Promise<Candidate[]> {
  const byInstance = new Map(from.rows.map((row) => [row.instance, row]));
  const sections = await verifiedSections(workspaceId, hits);
  const literal = literalLookup(query);
  return hits.flatMap((hit) => {
    const index = byInstance.get(hit.instance);
    if (!index) return []; // an instance this search did not ask for is never used
    const source = { index, backend: from.backend, section: sections.get(hit.key) };
    return hitCandidate(hit, source, literal) ?? [];
  });
}

/** Queries the eligible indexes and ranks what they return. Nothing is checked against the asker's access here. */
export async function retrieve(
  asked: Asked,
  rows: readonly IndexRow[],
): Promise<{ candidates: Candidate[]; aiMs: number }> {
  if (rows.length === 0) return { candidates: [], aiMs: 0 };
  const { workspaceId, scope, query } = asked;
  const backend = await searchBackend(workspaceId);
  const drives = backend.connected
    ? rows.filter((row) => row.kind === "drive" && isServed(row, backend))
    : [];
  const [{ hits, aiMs }, names] = await Promise.all([
    nativeSearch(searchBatches(rows, scope, backend), query),
    nameMatches(workspaceId, drives, query),
  ]);
  const found = await passages(asked, hits, { rows, backend });
  return { candidates: rankCandidates(found, names), aiMs };
}
