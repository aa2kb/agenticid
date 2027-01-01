import { describe, expect, it } from "vitest";

import { AVATAR_COLORS, AVATAR_EYES, AVATAR_SHAPES, avatarSrc } from "@/lib/agent/avatar";
import { MOTION_SEEDS, motionMs, poseOf, seedAt } from "@/lib/agent/avatar-motion";

import { avatarSvg, blobPath, normalizeAvatar, parseAvatarFile } from "./avatar-svg";

describe("avatar pictures", () => {
  it("draws every combination completely still, with eyes, no mouth and no border", () => {
    for (const shape of AVATAR_SHAPES) {
      for (const eyes of AVATAR_EYES) {
        for (const color of AVATAR_COLORS) {
          const svg = avatarSvg({ shape, eyes, color });
          expect(svg).not.toContain("<animate");
          expect(svg).not.toContain("<set");
          expect(svg).toContain("<ellipse");
          expect(svg).not.toContain("stroke");
        }
      }
    }
  });
  it("gives each shape its own outline", () => {
    expect(new Set(AVATAR_SHAPES.map((s) => blobPath(s))).size).toBe(AVATAR_SHAPES.length);
  });
  it("names the image from the look and reads it back", () => {
    const look = { shape: "soft", eyes: "oval", color: "rose" } as const;
    expect(avatarSrc(look)).toBe("/api/avatars/soft-rose-oval.svg");
    expect(parseAvatarFile("soft-rose-oval.svg")).toEqual(look);
    expect(parseAvatarFile("soft-rose-oval-x.svg")).toBeNull();
    expect(parseAvatarFile("nope-rose-oval.svg")).toBeNull();
  });
  it("shows an older value as the first of its kind", () => {
    expect(normalizeAvatar({ shape: "pebble", eyes: "wink", color: "indigo" })).toEqual({
      shape: "round",
      eyes: "oval",
      color: "emerald",
    });
  });

  it("keeps the saved shape, eyes and colour in every reaction", () => {
    for (const shape of AVATAR_SHAPES) {
      for (const eyes of AVATAR_EYES) {
        const still = avatarSvg({ shape, eyes, color: "blue" });
        for (const kind of ["wake", "settle"] as const) {
          const svg = avatarSvg({ shape, eyes, color: "blue" }, "square", { kind, seed: 3 });
          expect(svg).toContain(`d="${blobPath(shape)}"`);
          expect(svg).toContain("#67aeff");
          const widths = (x: string): (string | undefined)[] | undefined =>
            x.match(/<ellipse[^>]*? rx="[\d.]+"/g)?.map((e) => e.split('rx="')[1]);
          expect(widths(svg)).toEqual(widths(still));
        }
      }
    }
  });
});

describe("avatar reactions", () => {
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
    expect(wake(4)).toMatch(
      new RegExp(`attributeName="ry" values="${rest};${rest};3.26;3.05;3.05"`),
    );
    expect(Number(rest)).toBeLessThan(3.05);
  });
  it("gives every seed its own reaction, so neighbours never move alike", () => {
    const seeds = Array.from({ length: MOTION_SEEDS }, (_, i) => i);
    expect(new Set(seeds.map(wake)).size).toBe(MOTION_SEEDS);
    expect(new Set(seeds.map((s) => poseOf(s).wake)).size).toBeGreaterThan(10);
    expect(new Set(seeds.map((s) => Math.sign(poseOf(s).lean))).size).toBe(2);
  });
  it("keeps every reaction small", () => {
    for (let seed = 0; seed < MOTION_SEEDS; seed++) {
      const p = poseOf(seed);
      expect(Math.abs(p.lean)).toBeLessThanOrEqual(3.2);
      expect(Math.hypot(p.glance.x, p.glance.y)).toBeLessThan(2.1);
      expect(p.squash).toBeLessThanOrEqual(0.03);
      expect(p.wake).toBeLessThanOrEqual(1.6);
      expect(motionMs({ kind: "settle", seed })).toBeLessThan(750);
    }
  });
  it("settles from where the wake stayed", () => {
    for (let seed = 0; seed < MOTION_SEEDS; seed++) {
      const { hold } = poseOf(seed);
      expect(avatarSvg(look, "square", { kind: "wake", seed })).toContain(`${hold.x} ${hold.y}"`);
      expect(avatarSvg(look, "square", { kind: "settle", seed })).toContain(
        `values="${hold.x} ${hold.y};0 0"`,
      );
    }
  });
  it("gives each avatar its own first seed and another one on every later wake", () => {
    expect(seedAt("ann", 0)).not.toBe(seedAt("ann", 1));
    expect(new Set(Array.from({ length: MOTION_SEEDS }, (_, n) => seedAt("ann", n))).size).toBe(
      MOTION_SEEDS,
    );
    expect(
      new Set(["ann", "bob", "cy", "dee", "eve", "fay"].map((k) => seedAt(k, 0))).size,
    ).toBeGreaterThan(3);
  });
});
