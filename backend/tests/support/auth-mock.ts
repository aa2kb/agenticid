import { useSyncExternalStore } from "react";
import { vi } from "vitest";

import type { SessionState, SessionUser, SignInMode, SignInStatus } from "@/lib/auth-client";

type State = { user: SessionUser | null; pending: boolean; status: SignInStatus };

/** Fake Clerk session for page tests; change it with setAuth(). */
let state: State = { user: null, pending: false, status: "ready" };
const listeners = new Set<() => void>();

export function setAuth(next: Partial<State>) {
  state = { ...state, ...next };
  listeners.forEach((listen) => listen());
}

/** A signed-in user with a name. */
export const signedInUser: SessionUser = {
  id: "user_1",
  email: "jane@example.com",
  firstName: "Jane",
  lastName: "Doe",
};

export function resetAuth() {
  setAuth({ user: null, pending: false, status: "ready" });
  Object.values(authCalls).forEach((fn) => fn.mockClear());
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
  manageAccount: vi.fn(),
};

function useAuthState(): State {
  return useSyncExternalStore(
    (listen) => {
      listeners.add(listen);
      return () => listeners.delete(listen);
    },
    () => state,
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
export async function authClientMock() {
  const actual = await vi.importActual<typeof import("@/lib/auth-client")>("@/lib/auth-client");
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
