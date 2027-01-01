import { afterEach, describe, expect, it, vi } from "vitest";

import { authClient, hasProfile } from "./auth-client";

describe("hasProfile", () => {
  it("needs a first and last name", () => {
    expect(hasProfile(null)).toBe(false);
    expect(hasProfile({ id: "us_1", email: "a@example.com", firstName: "A", lastName: "" })).toBe(
      false,
    );
    expect(hasProfile({ id: "us_1", email: "a@example.com", firstName: "A", lastName: "B" })).toBe(
      true,
    );
  });
});

describe("openOrganization", () => {
  const global = globalThis as { Clerk?: unknown };
  afterEach(() => {
    global.Clerk = undefined;
  });

  it("saves the team on Clerk's server too, which setActive skips in a window without focus", async () => {
    const calls: string[] = [];
    const touch = vi.fn(async () => {
      calls.push("touch");
    });
    const setActive = vi.fn(async () => {
      calls.push("setActive");
    });
    global.Clerk = { loaded: true, session: { touch }, setActive };
    await authClient.openOrganization("org_a");
    expect(setActive).toHaveBeenCalledWith({ organization: "org_a" });
    expect(calls).toEqual(["setActive", "touch"]);
  });

  it("fails when the team could not be saved, so the page can say so", async () => {
    global.Clerk = {
      loaded: true,
      session: {
        touch: async () => {
          throw new Error("offline");
        },
      },
      setActive: async () => {},
    };
    await expect(authClient.openOrganization("org_a")).rejects.toThrow("offline");
  });
});
