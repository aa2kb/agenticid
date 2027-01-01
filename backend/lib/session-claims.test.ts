import { describe, expect, it } from "vitest";

import { toSessionClaims } from "./session-claims";

describe("toSessionClaims", () => {
  it("normalises email and names", () => {
    expect(
      toSessionClaims({ sub: "user_1", email: " Ana@Example.com ", first_name: null }),
    ).toEqual({
      clerkUserId: "user_1",
      email: "ana@example.com",
      firstName: "",
      lastName: "",
      orgId: null,
      orgRole: null,
    });
  });

  it("reads the active organization from session token v2 or v1", () => {
    const base = { sub: "user_1", email: "a@b.co" };
    expect(toSessionClaims({ ...base, o: { id: "org_v2" } })?.orgId).toBe("org_v2");
    expect(toSessionClaims({ ...base, org_id: "org_v1" })?.orgId).toBe("org_v1");
    expect(toSessionClaims({ ...base, o: { id: "ws_forged" } })?.orgId).toBeNull();
  });

  it("reads the role in that organization, and none without one", () => {
    const base = { sub: "user_1", email: "a@b.co" };
    expect(toSessionClaims({ ...base, o: { id: "org_v2", rol: "admin" } })?.orgRole).toBe(
      "org:admin",
    );
    expect(toSessionClaims({ ...base, org_id: "org_v1", org_role: "org:member" })?.orgRole).toBe(
      "org:member",
    );
    expect(toSessionClaims({ ...base, o: { id: "org_v2" } })?.orgRole).toBeNull();
    expect(toSessionClaims({ ...base, org_role: "org:admin" })?.orgRole).toBeNull();
  });

  it("rejects non-user subjects, bad emails and pending sessions", () => {
    expect(toSessionClaims({ sub: "sess_1", email: "a@b.co" })).toBeNull();
    expect(toSessionClaims({ sub: "user_1", email: "nope" })).toBeNull();
    expect(toSessionClaims({ sub: "user_1", email: "a@b.co", sts: "pending" })).toBeNull();
  });
});
