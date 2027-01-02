import type { Motion } from "./avatar-motion";
import { poseOf } from "./pose-of";

const SECOND_MS = 1000;

/** How long a motion plays, in milliseconds. */
export const motionMs = (motion: Motion): number =>
  Math.round(poseOf(motion.seed)[motion.kind] * SECOND_MS);
