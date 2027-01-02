import { AsyncLocalStorage } from "node:async_hooks";

import { useSyncExternalStore } from "react";
import { aroundEach, vi } from "vitest";

import type * as authClientModule from "@/lib/auth-client";
import type { SessionState, SessionUser, SignInStatus } from "@/lib/auth-client";
import type { SignInMode } from "@/lib/sign-in/sign-in-types";

type State = { user: SessionUser | null; pending: boolean; status: SignInStatus };

type AuthFixture = { state: State; listeners: Set<() => void> };

// Each test and its async callbacks share only their own session and subscriptions.
const sessions = new AsyncLocalStorage<AuthFixture>();
aroundEach(async (runTest) => {
  const state: State = { user: null, pending: false, status: "ready" };
  await sessions.run({ state, listeners: new Set() }, runTest);
});

function currentSession(): AuthFixture {
  const session = sessions.getStore();
  if (!session) throw new Error("The fake session needs a running test.");
  return session;
}

/** Apply a Clerk update and notify this test's subscribers. */
export function setAuth(next: Partial<State>): void {
  const session = currentSession();
  session.state = { ...session.state, ...next };
  for (const listen of session.listeners) listen();
}

/** A signed-in user with a name. */
export const signedInUser: SessionUser = {
  id: "user_1",
  email: "jane@example.com",
  firstName: "Jane",
  lastName: "Doe",
};

/** Return to a signed-out session and clear calls made by the test. */
export function resetAuth(): void {
  setAuth({ user: null, pending: false, status: "ready" });
  for (const spy of Object.values(authCalls)) spy.mockClear();
}

/** Spies for every auth call the app makes; tests can override their results. */
export const authCalls = {
  /** Emails starting with "new" sign up; others sign in. */
  sendCode: vi.fn(async (email: string): Promise<SignInMode> =>
    email.startsWith("new") ? "sign-up" : "sign-in",
  ),
  resendCode: vi.fn(async (_mode: SignInMode) => {}),
  /** Sign-in is signed in at once; sign-up asks for a name first. */
  verifyCode: vi.fn(async (mode: SignInMode, _code: string) => {
    if (mode === "sign-up") return "needs-name" as const;
    setAuth({ user: signedInUser });
    return "signed-in" as const;
  }),
  saveName: vi.fn(async (firstName: string, lastName: string) => {
    setAuth({ user: { id: "user_new", email: "new@example.com", firstName, lastName } });
  }),
  signOut: vi.fn(async () => setAuth({ user: null })),
  openOrganization: vi.fn(async (_orgId: string) => {}),
  manageAccount: vi.fn<() => void>(),
};

function useAuthState(): State {
  const session = currentSession();
  return useSyncExternalStore(
    (listen) => {
      session.listeners.add(listen);
      return () => {
        session.listeners.delete(listen);
      };
    },
    () => session.state,
  );
}

function useSession(): SessionState {
  const snapshot = useAuthState();
  return {
    data: snapshot.user && { user: snapshot.user, session: { id: "sess_current" } },
    isPending: snapshot.pending,
  };
}

/** Module replacement for @/lib/auth-client. */
export async function authClientMock(): Promise<typeof authClientModule> {
  const actual = await vi.importActual<typeof authClientModule>("@/lib/auth-client");
  return {
    ...actual,
    authClient: {
      useSession,
      useAccount: () => ({ imageUrl: undefined, manage: authCalls.manageAccount }),
      useStatus: () => useAuthState().status,
      signIn: {
        sendCode: authCalls.sendCode,
        resendCode: authCalls.resendCode,
        verifyCode: authCalls.verifyCode,
        saveName: authCalls.saveName,
      },
      signOut: authCalls.signOut,
      openOrganization: authCalls.openOrganization,
    },
  };
}
