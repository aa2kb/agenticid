import { itemRef } from "@/lib/items/item-ref";

import type { Candidate } from "./candidate";
import { hitRef } from "./hit-ref";
import type { IndexRow } from "./index-row";
import { isServed } from "./is-served";
import { sectionNode } from "./section-node";
import type { RawHit, SearchBackend } from "./types";
import type { VerifiedSection } from "./verified-sections";

type HitSource = {
  index: IndexRow;
  backend: SearchBackend;
  /** The published page range the hit names, when it names one. */
  section: VerifiedSection | undefined;
};

/** Page ranges only exist in the connected source of the drive that holds the PDF. */
const isPublished = ({ index, backend, section }: HitSource): boolean =>
  backend.connected !== undefined &&
  isServed(index, backend) &&
  index.kind === "drive" &&
  section?.driveId === index.sourceId;

/**
 * Filter before deduplication so a higher-ranked, unrelated passage from
 * the same file cannot displace the matching one. Names are matched apart (name-matches.ts).
 */
function holdsLiteral(hit: RawHit, literal: string): boolean {
  const passage = hit.text.replaceAll(/<!--\s*page \d+\s*-->|\[\[page \d+\]\]/gi, " ");
  return passage.toLowerCase().includes(literal);
}

/** The item a match names, or null when the match may not be used. */
export function hitCandidate(
  hit: RawHit,
  source: HitSource,
  literal: string | null,
): Candidate | null {
  const { index, section } = source;
  const node = sectionNode(hit.key);
  if (node && !isPublished(source)) return null;
  if (literal && index.kind === "drive" && !holdsLiteral(hit, literal)) return null;
  const ref = node ? itemRef("file", node) : hitRef(index, hit);
  if (!ref) return null;
  return {
    ref,
    pages: section?.range,
    text: hit.text,
    score: hit.score,
    at: Number(hit.metadata.updated) || hit.at,
    index,
    revision: hit.metadata.revision,
    key: hit.key.replace(/\.md$/, ""),
  };
}
