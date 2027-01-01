/**
 * How an avatar reacts to the pointer. An avatar is completely still (eyes half open) until the pointer is over it.
 * Then it plays one short "wake" (the eyes open, a small glance, a slight lean) and stays still again; when the pointer
 * leaves, one short "settle" (the eyes close back to rest). There is no loop. Every reaction comes from a seed, so two
 * avatars next to each other react differently, and the same avatar reacts a little differently each time.
 * Shared by the picture (server) and the hover behaviour (browser); the maths is plain numbers.
 */
export const MOTION_SEEDS = 24;
/** How open the eyes are at rest, as a share of their full height. */
export const REST_OPEN = 0.55;

export type MotionKind = "wake" | "settle";
export type Motion = { kind: MotionKind; seed: number };

/** A small repeatable random generator: the same seed always gives the same numbers. */
function random(seed: number): () => number {
  let a = (seed + 1) * 0x9e_37_79_b9;
  return () => {
    a = (a + 0x6d_2b_79_f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

const between = (r: () => number, low: number, high: number): number => low + (high - low) * r();
const sign = (r: () => number): -1 | 1 => (r() < 0.5 ? -1 : 1);

export type Pose = {
  /** Seconds the wake and the settle take. */
  wake: number;
  settle: number;
  /** When each eye starts to open, as a share of the wake. */
  delay: [number, number];
  /** The furthest glance of the eyes, in picture units (the blob is about 15 across), and where they stay afterwards. */
  glance: { x: number; y: number };
  hold: { x: number; y: number };
  /** Lean of the whole blob in degrees, and how much it squashes at most. */
  lean: number;
  squash: number;
};

export function poseOf(seed: number): Pose {
  const r = random(seed);
  const glance = { x: between(r, 0.7, 1.7) * sign(r), y: between(r, -1.1, 0.8) };
  return {
    wake: round(between(r, 1.05, 1.6)),
    settle: round(between(r, 0.45, 0.7)),
    delay: [round(between(r, 0.02, 0.16)), round(between(r, 0.02, 0.16))],
    glance,
    hold: { x: round(glance.x * 0.35), y: round(glance.y * 0.35) },
    lean: round(between(r, 1.2, 3.2) * sign(r)),
    squash: round(between(r, 0.012, 0.03)),
  };
}

const round = (n: number): number => Math.round(n * 100) / 100;

/** How long a motion plays, in milliseconds. */
export const motionMs = (motion: Motion) => Math.round(poseOf(motion.seed)[motion.kind] * 1000);

/** A stable number from text (an agent's handle), to give each avatar its own start in the seeds. */
export function seedFor(key: string): number {
  let h = 2_166_136_261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16_777_619);
  return (h >>> 0) % MOTION_SEEDS;
}

/** The seed for the n-th time an avatar wakes: always another one than the time before (5 and 24 share no factor). */
export const seedAt = (key: string, n: number): number => (seedFor(key) + n * 5) % MOTION_SEEDS;
