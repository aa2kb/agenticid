import { expect, it } from "vitest";

import { normalizeAvatar } from "./normalize-avatar";

it("shows an older value as the first of its kind", () => {
  const first = { shape: "round", eyes: "oval", color: "emerald" };
  expect(normalizeAvatar({ shape: "pebble", eyes: "wink", color: "indigo" })).toEqual(first);
  expect(normalizeAvatar({})).toEqual(first);
});

it("keeps a look it knows", () => {
  const look = { shape: "cloud", eyes: "relaxed", color: "rose" } as const;
  expect(normalizeAvatar(look)).toEqual(look);
});
