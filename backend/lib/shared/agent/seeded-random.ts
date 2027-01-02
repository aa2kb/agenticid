/** The constants of the Mulberry32 generator: its step, and where each seed starts. */
const STEP = 1_831_565_813;
const SPREAD = 2_654_435_769;
const FIRST_SHIFT = 15;
const SECOND_SHIFT = 7;
const LAST_SHIFT = 14;
const SECOND_FACTOR = 61;
/** One more than the largest 32-bit number. */
const RANGE = 4_294_967_296;

/** A small repeatable random generator: the same seed always gives the same numbers, each from 0 up to 1. */
export function seededRandom(seed: number): () => number {
  let state = (seed + 1) * SPREAD;
  return (): number => {
    // Multiplying by 1 keeps the sum within 32 bits.
    state = Math.imul(state + STEP, 1);
    let mixed = Math.imul(state ^ (state >>> FIRST_SHIFT), 1 | state);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> SECOND_SHIFT), SECOND_FACTOR | mixed);
    return ((mixed ^ (mixed >>> LAST_SHIFT)) >>> 0) / RANGE;
  };
}
