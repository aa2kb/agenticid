import { describe, expect, it } from "vitest";

import { read } from "./teams-response";

describe("Teams response validation", () => {
  it("preserves extra directory fields so privacy assertions can see them", () => {
    const entry = { slug: "ann", teams: [], manager: true };
    expect(read.agents({ data: { agents: [entry] } })).toEqual([entry]);
  });
  it("rejects malformed identifiers and missing page cursors", () => {
    expect(() => read.invitation({ data: { invitation: { id: 3 } } })).toThrow();
    expect(() => read.cursor({ data: { next: null } })).toThrow();
    expect(read.next({ data: { next: null } })).toBeNull();
  });
});
