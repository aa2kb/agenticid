/** The pages of a team's members. Cards hold ten rows: 10, 20 or 30 cards a page (phone, tablet, desktop). */
import "./setup";
import { expect, it } from "vitest";

import { seedWorld } from "../../../support/teams-world";
import type { Outcome } from "../../../support/teams-world";
import { read } from "./response";
import { seedBigTeam } from "./seed-big-team";
import { slugsOf } from "./slugs-of";
import { surfaces } from "./surfaces";

const MORE = 44;
const EVERYONE = 45; // with the owner

/** The pages from a cursor to the last one. */
async function pagesFrom(
  page: (cursor?: string) => Promise<Outcome>,
  cursor?: string,
): Promise<Outcome[]> {
  const shown = await page(cursor);
  const next = read.next(shown);
  return next === null ? [shown] : [shown, ...(await pagesFrom(page, next))];
}

it.each(surfaces)(
  "have no gaps or repeats at the width of 1, 2 or 3 columns ($name)",
  async (surface) => {
    const world = await seedWorld();
    const team = await seedBigTeam(world, MORE);
    const everyone = slugsOf(await surface.members(world.ann, team, { limit: 100 }));
    expect(new Set(everyone).size).toBe(EVERYONE);
    expect(everyone).toHaveLength(EVERYONE);
    expect(everyone[0]).toBe("ann"); // the owner first
    for (const limit of [10, 20, 30]) {
      const pages = await pagesFrom((cursor) =>
        surface.members(world.ann, team, { limit, cursor }),
      );
      expect(pages.flatMap((page) => slugsOf(page))).toEqual(everyone);
      expect(pages).toHaveLength(Math.ceil(EVERYONE / limit));
      expect(pages.every((page) => read.total(page) === EVERYONE)).toBe(true);
      expect(pages.slice(0, -1).every((page) => slugsOf(page).length === limit)).toBe(true);
    }
  },
);

it.each(surfaces)(
  "count what was searched, and start over for a garbled cursor ($name)",
  async (surface) => {
    const world = await seedWorld();
    const { ann, boss } = world;
    const team = await seedBigTeam(world, MORE);
    const list = await surface.members(ann, team, { limit: 25 });
    expect(read.members(list)).toHaveLength(25);
    const found = await surface.members(ann, team, { q: "Member 1", limit: 10 });
    expect(read.total(found)).toBe(10);
    expect(read.next(found)).toBeNull();
    // A cursor is a position: a garbled one starts from the first page instead of failing.
    const garbled = await surface.members(ann, team, { limit: 10, cursor: "nonsense" });
    expect(slugsOf(garbled)).toEqual(slugsOf(list).slice(0, 10));
    // The agent directory pages the same way.
    const directory = await surface.agents(boss, { team, limit: 10 });
    expect(read.total(directory)).toBe(EVERYONE);
    expect(read.agents(directory)).toHaveLength(10);
  },
);
