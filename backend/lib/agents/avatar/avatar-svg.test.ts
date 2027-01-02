import { expect, it } from "vitest";

import { AVATAR_COLORS, AVATAR_EYES, AVATAR_SHAPES } from "@/lib/agent/avatar";

import { avatarSvg } from "./avatar-svg";
import { blobPath } from "./blob-path";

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

it("keeps the saved shape, eyes and colour in every reaction", () => {
  for (const shape of AVATAR_SHAPES) {
    for (const eyes of AVATAR_EYES) {
      const still = avatarSvg({ shape, eyes, color: "blue" });
      for (const kind of ["wake", "settle"] as const) {
        const svg = avatarSvg({ shape, eyes, color: "blue" }, "square", { kind, seed: 3 });
        expect(svg).toContain(`d="${blobPath(shape)}"`);
        expect(svg).toContain("#67aeff");
        const widths = (picture: string): (string | undefined)[] | undefined =>
          picture.match(/<ellipse[^>]*? rx="[\d.]+"/g)?.map((eye) => eye.split('rx="')[1]);
        expect(widths(svg)).toEqual(widths(still));
      }
    }
  }
});

it("draws the portrait of a profile card in 4:5", () => {
  const look = { shape: "soft", eyes: "round", color: "amber" };
  expect(avatarSvg(look)).toContain('viewBox="-24 -24 48 48" width="96" height="96"');
  expect(avatarSvg(look, "card")).toContain('viewBox="-24 -20 48 60" width="192" height="240"');
});
