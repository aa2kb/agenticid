import { afterEach, describe, expect, it, vi } from "vitest";

import { getSessionToken } from "./clerk";

type FakeClerk = { loaded: boolean; session: { getToken: () => Promise<string> } | null };

const signedIn: FakeClerk = { loaded: true, session: { getToken: async () => "tok" } };
const loading: FakeClerk = { loaded: false, session: null };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("getSessionToken", () => {
  it("returns the token of the loaded session", async () => {
    vi.stubGlobal("Clerk", signedIn);
    expect(await getSessionToken()).toBe("tok");
  });

  it("waits for clerk-js to load", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Clerk", loading);
    const pending = getSessionToken();
    await vi.advanceTimersByTimeAsync(120);
    vi.stubGlobal("Clerk", signedIn);
    await vi.advanceTimersByTimeAsync(50);
    expect(await pending).toBe("tok");
  });

  it("fails with a clear message when Clerk never loads", async () => {
    vi.useFakeTimers();
    vi.stubGlobal("Clerk", loading);
    await Promise.all([
      expect(getSessionToken()).rejects.toThrow("Sign-in could not load"),
      vi.advanceTimersByTimeAsync(10_000),
    ]);
  });

  it("returns null when signed out", async () => {
    vi.stubGlobal("Clerk", { loaded: true, session: null });
    expect(await getSessionToken()).toBeNull();
  });
});
