import { afterEach, describe, expect, it, vi } from "vitest";

type FakeClerk = { loaded: boolean; session: { getToken: () => Promise<string> } | null };
const setClerk = (clerk: FakeClerk | undefined) =>
  ((globalThis as { Clerk?: FakeClerk | undefined }).Clerk = clerk);
const signedIn = (): FakeClerk => ({ loaded: true, session: { getToken: async () => "tok" } });

afterEach(() => {
  setClerk(undefined);
  vi.resetModules();
});

describe("getSessionToken", () => {
  it("returns null at once when Clerk is not used", async () => {
    const { getSessionToken } = await import("./clerk");
    expect(await getSessionToken()).toBeNull();
  });

  it("returns the token of the loaded session", async () => {
    const { getSessionToken } = await import("./clerk");
    setClerk(signedIn());
    expect(await getSessionToken()).toBe("tok");
  });

  it("waits for clerk-js to load when the app expects Clerk", async () => {
    const { expectClerk, getSessionToken } = await import("./clerk");
    expectClerk();
    setClerk({ loaded: false, session: null });
    const pending = getSessionToken();
    setTimeout(() => setClerk(signedIn()), 120);
    expect(await pending).toBe("tok");
  });

  it("returns null when signed out", async () => {
    const { expectClerk, getSessionToken } = await import("./clerk");
    expectClerk();
    setClerk({ loaded: true, session: null });
    expect(await getSessionToken()).toBeNull();
  });
});
