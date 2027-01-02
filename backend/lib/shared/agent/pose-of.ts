import type { Pose } from "./avatar-motion";
import { seededRandom } from "./seeded-random";

type Range = { readonly low: number; readonly high: number };

/** Between which numbers each part of a reaction falls (see `Pose` for the units). */
const GLANCE_X: Range = { low: 0.7, high: 1.7 };
const GLANCE_Y: Range = { low: -1.1, high: 0.8 };
const WAKE: Range = { low: 1.05, high: 1.6 };
const SETTLE: Range = { low: 0.45, high: 0.7 };
const DELAY: Range = { low: 0.02, high: 0.16 };
const LEAN: Range = { low: 1.2, high: 3.2 };
const SQUASH: Range = { low: 0.012, high: 0.03 };
/** How much of the glance stays when the wake is over. */
const HELD = 0.35;
const HALF = 0.5;
const HUNDREDTHS = 100;

const round = (value: number): number => Math.round(value * HUNDREDTHS) / HUNDREDTHS;

const between = (random: () => number, { low, high }: Range): number =>
  low + (high - low) * random();

const sign = (random: () => number): -1 | 1 => (random() < HALF ? -1 : 1);

/** What an avatar does for one seed. The numbers are drawn in this order; another order gives every seed another pose. */
export function poseOf(seed: number): Pose {
  const random = seededRandom(seed);
  const glance = { x: between(random, GLANCE_X) * sign(random), y: between(random, GLANCE_Y) };
  return {
    wake: round(between(random, WAKE)),
    settle: round(between(random, SETTLE)),
    delay: [round(between(random, DELAY)), round(between(random, DELAY))],
    glance,
    hold: { x: round(glance.x * HELD), y: round(glance.y * HELD) },
    lean: round(between(random, LEAN) * sign(random)),
    squash: round(between(random, SQUASH)),
  };
}
