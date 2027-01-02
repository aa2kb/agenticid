import { describe, expect, it } from "vitest";

import type { GrantedSubject } from "./granted-subjects";
import { rosterOf } from "./roster-of";

const owner = { id: "ag_owner", name: "Ann" };
const subject = (id: string, role = "viewer"): GrantedSubject => ({
  parent: "drv_1",
  type: "agent",
  id,
  role,
});

describe("rosterOf", () => {
  it("keeps the members from a reader, who only learns that the item is shared", () => {
    const row = { id: "drv_1", role: "viewer", owner };
    expect(rosterOf(row, [subject("ag_secret")])).toEqual({
      owner: { type: "agent", ...owner },
      shared: true,
      members: [],
      overflow: 0,
    });
    expect(rosterOf(row, []).shared).toBe(true);
  });

  it("shows the owner four members and counts the rest", () => {
    const row = { id: "drv_1", role: "owner", owner };
    const members = ["a", "b", "c", "d", "e", "f"].map((id) => subject(id));
    const roster = rosterOf(row, members);
    expect(roster.members).toEqual(members.slice(0, 4));
    expect(roster.overflow).toBe(2);
  });

  it("calls an item private while only its owner is on it, unless it is a shared kind", () => {
    const row = { id: "drv_1", role: "owner", owner };
    expect(rosterOf(row, []).shared).toBe(false);
    expect(rosterOf({ ...row, kind: "shared" }, []).shared).toBe(true);
  });

  it("names the granted owner before the creator and never lists them as a member", () => {
    const row = { id: "db_1", role: "owner", creator: { id: "ag_maker", name: "Mia" } };
    const granted = subject("ag_new", "owner");
    expect(rosterOf(row, [granted])).toMatchObject({ owner: granted, members: [], shared: false });
    expect(rosterOf(row, []).owner).toMatchObject({ type: "agent", id: "ag_maker", name: "Mia" });
  });
});
