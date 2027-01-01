/**
 * An agent's avatar as an SVG image: a soft blob with eyes, completely still. The console swaps in a short "wake" or "settle"
 * picture (see lib/agent/avatar-motion.ts) while the pointer is over an avatar, so nothing moves on its own. No mouth, no border.
 * The console shows it through the stock Avatar image (GET /api/avatars/<shape>-<eyes>-<color>.svg), so the same
 * picture is used in the directory, the profile card and the editor, and a draft is just another address.
 *
 * Bloub shaping functions (the blob outline: radii around a circle, smoothed into a closed curve), jeremy-prt/bloub,
 * b4bb3c1b5f93c7b87a2e8d620f667c4093d97749
 * MIT License. Copyright (c) 2026 Jérémy Perret. Permission is hereby granted, free of charge, to any person obtaining
 * a copy of this software and associated documentation files (the "Software"), to deal in the Software without
 * restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense,
 * and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to
 * the following conditions: The above copyright notice and this permission notice shall be included in all copies or
 * substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.
 */
import type { Avatar, AvatarColor, AvatarEyes, AvatarShape } from "@/lib/agent/avatar";
import {
  AVATAR_COLORS,
  AVATAR_EYES,
  AVATAR_SHAPES,
  isColor,
  isEyes,
  isShape,
} from "@/lib/agent/avatar";
import { REST_OPEN, poseOf } from "@/lib/agent/avatar-motion";
import type { Motion } from "@/lib/agent/avatar-motion";

const POINTS = 64;
const TAU = Math.PI * 2;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const angles = Array.from({ length: POINTS }, (_, i) => (i / POINTS) * TAU);

type Form = { radii: number[]; rot: number; cx: number; cy: number; sx: number; sy: number };
function points(form: Form, scale: number): { x: number; y: number }[] {
  const cos = Math.cos(form.rot);
  const sin = Math.sin(form.rot);
  return angles.map((angle, i) => {
    const r = form.radii[i] ?? 1;
    const x = r * Math.cos(angle);
    const y = r * Math.sin(angle);
    return {
      x: ((x * cos - y * sin) * form.sx + form.cx) * scale,
      y: ((x * sin + y * cos) * form.sy + form.cy) * scale,
    };
  });
}

function curve(pts: { x: number; y: number }[], tension = 1 / 6): string {
  const n = pts.length;
  let d = `M${round2(pts[0]!.x)} ${round2(pts[0]!.y)}`;
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n]!;
    const p1 = pts[i]!;
    const p2 = pts[(i + 1) % n]!;
    const p3 = pts[(i + 2) % n]!;
    d += `C${round2(p1.x + (p2.x - p0.x) * tension)} ${round2(p1.y + (p2.y - p0.y) * tension)} ${round2(p2.x - (p3.x - p1.x) * tension)} ${round2(p2.y - (p3.y - p1.y) * tension)} ${round2(p2.x)} ${round2(p2.y)}`;
  }
  return `${d}Z`;
}

/** The number of lobes of each shape. */
const LOBES: Record<AvatarShape, number> = {
  round: 1,
  clover: 3,
  soft: 4,
  star: 5,
  cloud: 6,
  ripple: 7,
};

/** The outline of a shape. */
export function blobPath(shape: AvatarShape): string {
  const lobes = LOBES[shape];
  const rest: Form = {
    radii: angles.map((a) => 1 + 0.12 * Math.cos(a * lobes)),
    rot: -Math.PI / 2,
    cx: 0,
    cy: 0,
    sx: 1,
    sy: 1,
  };
  return curve(points(rest, 15));
}

/** Eye size (rx, ry) per look. */
const EYES: Record<AvatarEyes, [number, number]> = {
  oval: [1.8, 3.05],
  round: [2.2, 2.2],
  relaxed: [2.4, 1.25],
};
/** Eyes, light and dark skin per colour. */
const COLORS: Record<AvatarColor, [string, string, string]> = {
  emerald: ["#0b2829", "#4ce5b4", "#087b66"],
  blue: ["#101d39", "#67aeff", "#2a58ba"],
  violet: ["#271641", "#bfa1ff", "#7445ca"],
  amber: ["#33200e", "#ffd483", "#c07721"],
  rose: ["#361727", "#ff9db7", "#b53867"],
};

/** The look of an avatar, falling back to the first of each list for a value an older record may still hold. */
export const normalizeAvatar = (a: { shape?: string; eyes?: string; color?: string }): Avatar => ({
  shape: isShape(a.shape ?? "") ? (a.shape as AvatarShape) : AVATAR_SHAPES[0],
  eyes: isEyes(a.eyes ?? "") ? (a.eyes as AvatarEyes) : AVATAR_EYES[0],
  color: isColor(a.color ?? "") ? (a.color as AvatarColor) : AVATAR_COLORS[0],
});

/** The card is the portrait of the profile card (4:5, the blob in its upper half); the square is for small pictures. */
export type AvatarFrame = "square" | "card";

/** The backdrop and status colour a card takes from an avatar colour. */
export const AVATAR_TONES: Record<AvatarColor, { backdrop: string; status: string }> = {
  emerald: { backdrop: "#0b2829", status: "#4ce5b4" },
  blue: { backdrop: "#101d39", status: "#67aeff" },
  violet: { backdrop: "#271641", status: "#bfa1ff" },
  amber: { backdrop: "#33200e", status: "#ffd483" },
  rose: { backdrop: "#361727", status: "#ff9db7" },
};

const SPLINE = "0.4 0 0.2 1";

/** One animation that plays once and holds its last value: the values it passes through, when (0 to 1 of the duration), how long. */
function move(
  attribute: "ry" | "translate" | "rotate" | "scale",
  values: (string | number)[],
  times: number[],
  seconds: number,
): string {
  const common = `values="${values.join(";")}" keyTimes="${times.join(";")}" dur="${seconds}s" fill="freeze" calcMode="spline" keySplines="${times
    .slice(1)
    .map(() => SPLINE)
    .join(";")}"`;
  return attribute === "ry"
    ? `<animate attributeName="ry" ${common}/>`
    : `<animateTransform attributeName="transform" type="${attribute}" ${common}/>`;
}

/** The moving parts of a reaction: each eye opening or closing, the glance of both eyes, and (only on the way in) the lean and squash of the blob. */
function reaction(motion: Motion, fullRy: number) {
  const pose = poseOf(motion.seed);
  const rest = round2(fullRy * REST_OPEN);
  const { glance, hold } = pose;
  if (motion.kind === "settle") {
    const closing = move("ry", [fullRy, rest], [0, 1], pose.settle);
    return {
      ry: rest,
      eye: [closing, closing],
      glance: move("translate", [`${hold.x} ${hold.y}`, "0 0"], [0, 1], pose.settle),
      lean: "",
      squash: "",
    };
  }
  const opening = (delay: number): string =>
    move(
      "ry",
      [rest, rest, round2(fullRy * 1.07), fullRy, fullRy],
      [0, delay, round2(delay + 0.28), round2(delay + 0.42), 1],
      pose.wake,
    );
  const squash = [`${round2(1 + pose.squash)} ${round2(1 - pose.squash * 0.8)}`];
  return {
    ry: fullRy,
    eye: [opening(pose.delay[0]), opening(pose.delay[1])],
    glance: move(
      "translate",
      [
        "0 0",
        "0 0",
        `${glance.x} ${glance.y}`,
        `${round2(glance.x * 0.8)} ${round2(glance.y * 0.8)}`,
        `${hold.x} ${hold.y}`,
      ],
      [0, 0.25, 0.5, 0.7, 1],
      pose.wake,
    ),
    lean: move(
      "rotate",
      ["0 0 0", `${pose.lean} 0 0`, `${round2(-pose.lean * 0.4)} 0 0`, "0 0 0"],
      [0, 0.2, 0.5, 1],
      pose.wake,
    ),
    squash: move("scale", ["1 1", ...squash, "1 1"], [0, 0.4, 1], pose.wake),
  };
}

/** The avatar picture. Without `motion` it is still; with one it plays that reaction once and holds its last pose. */
export function avatarSvg(
  input: { shape?: string; eyes?: string; color?: string },
  frame: AvatarFrame = "square",
  motion?: Motion,
): string {
  const { shape, eyes, color } = normalizeAvatar(input);
  const [rx, ry] = EYES[eyes];
  const [ink, light, dark] = COLORS[color];
  const play = motion
    ? reaction(motion, ry)
    : { ry: round2(ry * REST_OPEN), eye: ["", ""], glance: "", lean: "", squash: "" };
  const eye = (cx: number, i: 0 | 1): string =>
    `<ellipse cx="${cx}" cy="0" rx="${rx}" ry="${play.ry}">${play.eye[i]}</ellipse>`;
  const blob = `<path d="${blobPath(shape)}" fill="url(#s)"/><g fill="${ink}">${play.glance}${eye(-4.1, 0)}${eye(4.1, 1)}</g>`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${frame === "card" ? "-24 -20 48 60" : "-24 -24 48 48"}" width="${frame === "card" ? 192 : 96}" height="${frame === "card" ? 240 : 96}">` +
    `<defs><linearGradient id="s" x2="85%" y2="100%"><stop stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></linearGradient>` +
    `<radialGradient id="h"><stop stop-color="${light}" stop-opacity=".28"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient></defs>` +
    `<circle r="24" fill="url(#h)"/>${
      play.lean ? `<g>${play.lean}<g>${play.squash}${blob}</g></g>` : blob
    }</svg>`
  );
}

/** `round-emerald-oval.svg` → the look it names, or null. */
export function parseAvatarFile(file: string): Avatar | null {
  const [shape, color, eyes, extra] = file.replace(/\.svg$/, "").split("-");
  if (
    extra !== undefined ||
    !shape ||
    !color ||
    !eyes ||
    !isShape(shape) ||
    !isColor(color) ||
    !isEyes(eyes)
  ) {
    return null;
  }
  return { shape, eyes, color };
}
