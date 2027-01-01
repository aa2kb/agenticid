import type { Candidate } from "./candidate";
import { currentText } from "./current";
import type { LiveText } from "./current";
import { groupBy } from "./group-by";
import { readIndexSpec } from "./index-spec";
import { isServed } from "./is-served";
import type { SearchBackend } from "./types";

/** What a record says now; null when it is no longer searchable. Other matches have no entry. */
export type LiveTexts = ReadonlyMap<Candidate, LiveText | null>;

async function textsOfIndex(list: Candidate[]): Promise<[Candidate, LiveText | null][]> {
  const spec = readIndexSpec(list[0]?.index.spec ?? "");
  if (spec.kind !== "records") throw new Error("Wrong kind of index");
  const texts = await currentText(
    spec,
    list.map((candidate) => candidate.key),
  );
  return list.map((candidate) => [candidate, texts.get(candidate.key) ?? null]);
}

/** Read connected records again. Table hits get their current text and timestamp together
 * from the authorized row resolver, so no customer store is queried on the strength of a hit. */
export async function liveTexts(group: Candidate[], backend: SearchBackend): Promise<LiveTexts> {
  const records = group.filter(
    ({ index }) => backend.connected && index.kind === "records" && isServed(index, backend),
  );
  const byIndex = groupBy(records, ({ index }) => index.id);
  const texts = await Promise.all(byIndex.map(async (list) => textsOfIndex(list)));
  return new Map(texts.flat());
}
