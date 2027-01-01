/**
 * Cloudflare AI Search through the Worker's namespace binding (`AI_SEARCH`, one namespace per environment). Drive and table instances read a
 * connected source itself (a drive's R2 bucket, or a query on D1) with a service token registered in AI Search, and keeps itself
 * current with its own sync jobs. Records use the Items API after commit. Instances are created and updated at run time; the instance ids are generated here and never come from a caller. A native search request
 * names at most 10 instances (types.ts); the engine batches.
 */
import type { AiSearchBinding } from "./ai-search-binding";
import { instanceDefinition } from "./instance-definition";
import { latestJob } from "./latest-job";
import { nativeHits } from "./native-hits";
import type { IndexSpec, RecordItems, SearchBackend } from "./types";

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);
const alreadyExists = (error: unknown): boolean =>
  /already exists|conflict|duplicate|409/i.test(messageOf(error));
const isGone = (error: unknown): boolean => /not.?found|7002|404/i.test(messageOf(error));

async function ensure(binding: AiSearchBinding, spec: IndexSpec, tokenId: string): Promise<void> {
  const { source, reading } = instanceDefinition(spec, tokenId);
  try {
    await binding.create({ id: spec.instance, ...source, ...reading });
  } catch (error) {
    if (!alreadyExists(error)) throw error;
    if (spec.kind === "records") return; // Retry after a successful creation with a lost acknowledgement.
    const instance = binding.get(spec.instance);
    if (!instance.update) throw error;
    // An instance keeps its source; only how it reads it can change.
    await instance.update({ ...reading, paused: false });
  }
}

async function pause(binding: AiSearchBinding, instance: string): Promise<void> {
  try {
    await binding.get(instance).update?.({ paused: true });
  } catch (error) {
    if (!isGone(error)) throw error;
  }
}

function recordItems(binding: AiSearchBinding, instance: string): RecordItems {
  const { items } = binding.get(instance);
  if (!items) throw new Error("Search item storage unavailable");
  return items;
}

/** Search on Cloudflare. `tokenId` names the service token with which the instances read their sources. */
export const cloudflareBackend = (
  binding: AiSearchBinding,
  { tokenId }: { tokenId: string },
): SearchBackend => ({
  mode: "cloudflare",
  records: (instance) => recordItems(binding, instance),
  ensure: async (spec) => ensure(binding, spec, tokenId),
  sync: async (instance) => {
    await binding.get(instance).jobs?.create({});
  },
  connected: {
    latestSync: async (instance) => latestJob(binding, instance),
    pause: async (instance) => pause(binding, instance),
  },
  search: async (input) => nativeHits(binding, input),
});
