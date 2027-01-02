import { expect, it } from "vitest";

import { isStale } from "./is-stale";

const early = new Date(1000);
const late = new Date(2000);
const open = { clerkUpdatedAt: early, deletedAt: null };

it("takes a newer change and refuses an older or repeated one", () => {
  expect(isStale(open, { clerkUpdatedAt: late, deletedAt: null })).toBe(false);
  expect(isStale({ ...open, clerkUpdatedAt: late }, open)).toBe(true);
  expect(isStale(open, { clerkUpdatedAt: new Date(1000), deletedAt: null })).toBe(true);
});

it("lets a deletion win a tie, but not over a newer revision", () => {
  const deletion = { clerkUpdatedAt: early, deletedAt: early };
  expect(isStale(open, deletion)).toBe(false);
  expect(isStale({ ...open, clerkUpdatedAt: late }, deletion)).toBe(true);
});

it("never changes a deleted record", () => {
  const deleted = { clerkUpdatedAt: early, deletedAt: early };
  expect(isStale(deleted, { clerkUpdatedAt: late, deletedAt: null })).toBe(true);
  expect(isStale(deleted, { clerkUpdatedAt: late, deletedAt: late })).toBe(true);
});
