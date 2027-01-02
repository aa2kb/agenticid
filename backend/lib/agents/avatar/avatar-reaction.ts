import { REST_OPEN } from "@/lib/agent/avatar-motion";
import type { Motion, Pose } from "@/lib/agent/avatar-motion";
import { poseOf } from "@/lib/agent/pose-of";

import { playOnce } from "./play-once";
import { roundHundredths } from "./round-hundredths";

/** The moving parts of a picture: the eyes opening or closing, the glance of both, and the lean and squash of the blob. */
export type Reaction = {
  /** The height of the eyes outside the animation. */
  ry: number;
  leftEye: string;
  rightEye: string;
  glance: string;
  lean: string;
  squash: string;
};

/** How far the eyes open past their full height, before they come back to it. */
const WIDE_OPEN = 1.07;
/** When an eye is at its widest and when it is back, as a share of the wake after its own start. */
const WIDEST_AFTER = 0.28;
const OPEN_AFTER = 0.42;
/** What is left of the glance and of the lean on the way back. */
const GLANCE_BACK = 0.8;
const LEAN_BACK = 0.4;
/** How much the blob loses in height for what it gains in width. */
const SQUASH_HEIGHT = 0.8;
/** When each movement starts, is at its furthest and is on its way back, as a share of the wake. */
const GLANCE = { starts: 0.25, furthest: 0.5, back: 0.7 };
const LEAN = { furthest: 0.2, back: 0.5 };
const SQUASH = { furthest: 0.4 };

const restHeight = (fullHeight: number): number => roundHundredths(fullHeight * REST_OPEN);

/** An eye opening from rest, a little too wide at first. */
function opening(fullHeight: number, delay: number, seconds: number): string {
  const rest = restHeight(fullHeight);
  const widest = roundHundredths(fullHeight * WIDE_OPEN);
  return playOnce("ry", {
    values: [rest, rest, widest, fullHeight, fullHeight],
    times: [
      0,
      delay,
      roundHundredths(delay + WIDEST_AFTER),
      roundHundredths(delay + OPEN_AFTER),
      1,
    ],
    seconds,
  });
}

function glancing({ glance, hold, wake }: Pose): string {
  const back = `${roundHundredths(glance.x * GLANCE_BACK)} ${roundHundredths(glance.y * GLANCE_BACK)}`;
  const values = ["0 0", "0 0", `${glance.x} ${glance.y}`, back, `${hold.x} ${hold.y}`];
  const times = [0, GLANCE.starts, GLANCE.furthest, GLANCE.back, 1];
  return playOnce("translate", { values, times, seconds: wake });
}

function leaning({ lean, wake }: Pose): string {
  const back = roundHundredths(-lean * LEAN_BACK);
  const values = ["0 0 0", `${lean} 0 0`, `${back} 0 0`, "0 0 0"];
  const times = [0, LEAN.furthest, LEAN.back, 1];
  return playOnce("rotate", { values, times, seconds: wake });
}

function squashing({ squash, wake }: Pose): string {
  const wide = roundHundredths(1 + squash);
  const low = roundHundredths(1 - squash * SQUASH_HEIGHT);
  const values = ["1 1", `${wide} ${low}`, "1 1"];
  return playOnce("scale", { values, times: [0, SQUASH.furthest, 1], seconds: wake });
}

function wakeUp(pose: Pose, fullHeight: number): Reaction {
  const [left, right] = pose.delay;
  return {
    ry: fullHeight,
    leftEye: opening(fullHeight, left, pose.wake),
    rightEye: opening(fullHeight, right, pose.wake),
    glance: glancing(pose),
    lean: leaning(pose),
    squash: squashing(pose),
  };
}

function settleDown({ hold, settle }: Pose, fullHeight: number): Reaction {
  const ry = restHeight(fullHeight);
  const toRest = { times: [0, 1], seconds: settle };
  const closing = playOnce("ry", { ...toRest, values: [fullHeight, ry] });
  const glance = playOnce("translate", { ...toRest, values: [`${hold.x} ${hold.y}`, "0 0"] });
  return { ry, leftEye: closing, rightEye: closing, glance, lean: "", squash: "" };
}

/** What moves in the picture of a look with eyes this high; without a motion nothing does. The blob leans only in the wake. */
export function avatarReaction(motion: Motion | undefined, fullHeight: number): Reaction {
  if (!motion) {
    const ry = restHeight(fullHeight);
    return { ry, leftEye: "", rightEye: "", glance: "", lean: "", squash: "" };
  }
  const pose = poseOf(motion.seed);
  return motion.kind === "settle" ? settleDown(pose, fullHeight) : wakeUp(pose, fullHeight);
}
