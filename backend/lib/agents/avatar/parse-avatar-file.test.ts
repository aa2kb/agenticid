import { expect, it } from "vitest";

import { avatarSrc } from "@/lib/agent/avatar-src";

import { parseAvatarFile } from "./parse-avatar-file";

it("names the image from the look and reads it back", () => {
  const look = { shape: "soft", eyes: "oval", color: "rose" } as const;
  expect(avatarSrc(look)).toBe("/api/avatars/soft-rose-oval.svg");
  expect(parseAvatarFile("soft-rose-oval.svg")).toEqual(look);
  expect(parseAvatarFile("soft-rose-oval-x.svg")).toBeNull();
  expect(parseAvatarFile("nope-rose-oval.svg")).toBeNull();
});

it("reads no look from a name with an unknown or missing part", () => {
  for (const file of [
    "",
    "soft.svg",
    "soft-rose.svg",
    "soft-mint-oval.svg",
    "soft-rose-wink.svg",
  ]) {
    expect(parseAvatarFile(file)).toBeNull();
  }
});
