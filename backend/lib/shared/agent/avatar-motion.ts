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
