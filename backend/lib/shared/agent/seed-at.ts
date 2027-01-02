import { MOTION_SEEDS } from "./avatar-motion";

/** The constants of the FNV-1a hash. */
const HASH_START = 2_166_136_261;
const HASH_FACTOR = 16_777_619;
/** Shares no factor with the number of seeds, so every seed gets its turn. */
const SEED_STEP = 5;

/** A stable number from text (an agent's handle), to give each avatar its own start in the seeds. */
function firstSeed(key: string): number {
  let hash = HASH_START;
  for (let index = 0; index < key.length; index++) {
    hash = Math.imul(hash ^ (key.charAt(index).codePointAt(0) ?? 0), HASH_FACTOR);
  }
  return (hash >>> 0) % MOTION_SEEDS;
}

/** The seed for the n-th time an avatar wakes: always another one than the time before. */
export const seedAt = (key: string, times: number): number =>
  (firstSeed(key) + times * SEED_STEP) % MOTION_SEEDS;
