import { AVATAR_COLORS, AVATAR_EYES, AVATAR_SHAPES } from "./avatar";
import type { Avatar } from "./avatar";

/** One of a list, which is never empty. */
const pick = <Choice>(list: readonly [Choice, ...Choice[]], random: () => number): Choice =>
  list[Math.floor(random() * list.length)] ?? list[0];

/** A random avatar. `random` is injectable for tests. */
export const randomAvatar = (random: () => number = Math.random): Avatar => ({
  shape: pick(AVATAR_SHAPES, random),
  eyes: pick(AVATAR_EYES, random),
  color: pick(AVATAR_COLORS, random),
});
