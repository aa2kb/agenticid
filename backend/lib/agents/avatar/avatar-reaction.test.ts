import { expect, it } from "vitest";

import { MOTION_SEEDS } from "@/lib/agent/avatar-motion";
import { motionMs } from "@/lib/agent/motion-ms";
import { poseOf } from "@/lib/agent/pose-of";
import { seedAt } from "@/lib/agent/seed-at";

import { avatarSvg } from "./avatar-svg";

const look = { shape: "cloud", eyes: "oval", color: "violet" } as const;
const wake = (seed: number): string => avatarSvg(look, "square", { kind: "wake", seed });

it("plays each reaction once and holds the last pose, never looping", () => {
  for (const seed of [0, 7, 23]) {
    for (const kind of ["wake", "settle"] as const) {
      const svg = avatarSvg(look, "square", { kind, seed });
      expect(svg).toContain("<animate");
      expect(svg).toContain('fill="freeze"');
      expect(svg).not.toContain("repeatCount");
      expect(svg).not.toContain("indefinite");
    }
  }
});

it("opens the eyes in the wake and closes them back to the still picture in the settle", () => {
  const still = avatarSvg(look);
  const rest = /<ellipse[^>]*ry="([\d.]+)"/.exec(still)![1]!;
  const settle = avatarSvg(look, "square", { kind: "settle", seed: 4 });
  expect(settle).toContain(`ry="${rest}"`); // the settle ends where the still picture is
  expect(settle).toMatch(new RegExp(`attributeName="ry" values="3.05;${rest}"`));
  expect(wake(4)).toMatch(new RegExp(`attributeName="ry" values="${rest};${rest};3.26;3.05;3.05"`));
  expect(Number(rest)).toBeLessThan(3.05);
});

it("gives every seed its own reaction, so neighbours never move alike", () => {
  const seeds = Array.from({ length: MOTION_SEEDS }, (_, index) => index);
  expect(new Set(seeds.map((seed) => wake(seed))).size).toBe(MOTION_SEEDS);
  expect(new Set(seeds.map((seed) => poseOf(seed).wake)).size).toBeGreaterThan(10);
  expect(new Set(seeds.map((seed) => Math.sign(poseOf(seed).lean))).size).toBe(2);
});

it("keeps every reaction small", () => {
  for (let seed = 0; seed < MOTION_SEEDS; seed++) {
    const pose = poseOf(seed);
    expect(Math.abs(pose.lean)).toBeLessThanOrEqual(3.2);
    expect(Math.hypot(pose.glance.x, pose.glance.y)).toBeLessThan(2.1);
    expect(pose.squash).toBeLessThanOrEqual(0.03);
    expect(pose.wake).toBeLessThanOrEqual(1.6);
    expect(motionMs({ kind: "settle", seed })).toBeLessThan(750);
  }
});

it("settles from where the wake stayed", () => {
  for (let seed = 0; seed < MOTION_SEEDS; seed++) {
    const { hold } = poseOf(seed);
    expect(wake(seed)).toContain(`${hold.x} ${hold.y}"`);
    expect(avatarSvg(look, "square", { kind: "settle", seed })).toContain(
      `values="${hold.x} ${hold.y};0 0"`,
    );
  }
});

it("gives each avatar its own first seed and another one on every later wake", () => {
  expect(seedAt("ann", 0)).not.toBe(seedAt("ann", 1));
  const later = Array.from({ length: MOTION_SEEDS }, (_, times) => seedAt("ann", times));
  expect(new Set(later).size).toBe(MOTION_SEEDS);
  const first = ["ann", "bob", "cy", "dee", "eve", "fay"].map((key) => seedAt(key, 0));
  expect(new Set(first).size).toBeGreaterThan(3);
});
