/**
 * Auth for the web app, backed by Clerk. Pages use only this object, so tests swap it in one place
 * (src/test/auth-mock.ts). Account features (name change, email change, devices) go here too when needed.
 */
import { useAuth, useClerk, useUser } from "@clerk/react";
import { useEffect, useState } from "react";

import { clerk } from "./clerk";
import * as signIn from "./clerk-sign-in";

export type SessionUser = {
  id: string;
  email: string;
  firstName?: string | null;
  lastName?: string | null;
};
export type SessionState = {
  data: { user: SessionUser; session: { id: string } } | null;
  isPending: boolean;
};

/** Signed in, and first and last name are known. */
export function hasProfile(user: SessionUser | null | undefined): boolean {
  return Boolean(user?.firstName?.trim() && user?.lastName?.trim());
}

/** Clerk's session and user, in the shape the pages read. */
function useSession(): SessionState {
  const { isLoaded, isSignedIn, sessionId } = useAuth();
  const { user } = useUser();
  if (!isLoaded) return { data: null, isPending: true };
  if (!isSignedIn || !user || !sessionId) return { data: null, isPending: false };
  const sessionUser = {
    id: user.id,
    email: user.primaryEmailAddress?.emailAddress ?? "",
    firstName: user.firstName,
    lastName: user.lastName,
  };
  return { data: { user: sessionUser, session: { id: sessionId } }, isPending: false };
}

/** Whether clerk-js has loaded, so a code can really be sent. */
export type SignInStatus = "loading" | "ready" | "unavailable";

/** clerk-js gives up after 15 seconds; say so sooner. A late load still switches back to "ready". */
const LOAD_LIMIT_MS = 6000;

function useStatus(): SignInStatus {
  const instance = useClerk();
  const [status, setStatus] = useState<SignInStatus>("loading");
  useEffect(() => {
    const limit = setTimeout(() => setStatus("unavailable"), LOAD_LIMIT_MS);
    const onStatus = (next: string): void => {
      if (next === "loading") return;
      clearTimeout(limit);
      setStatus(next === "error" ? "unavailable" : "ready");
    };
    instance.on("status", onStatus, { notify: true });
    return () => {
      clearTimeout(limit);
      instance.off("status", onStatus);
    };
  }, [instance]);
  return status;
}

/** The account's picture, and Clerk's own profile window (the one prebuilt Clerk screen: account settings). */
function useAccount(): { imageUrl: string | undefined; manage: () => void } {
  const { user } = useUser();
  const instance = useClerk();
  return { imageUrl: user?.imageUrl, manage: () => instance.openUserProfile() };
}

export const authClient = {
  useSession,
  useAccount,
  useStatus,
  signIn: {
    sendCode: signIn.sendCode,
    resendCode: signIn.resendCode,
    verifyCode: signIn.verifyCode,
    saveName: signIn.saveName,
  },
  /** The empty callback stops Clerk's own redirect: the page load that follows is ours (shared/hooks/use-sign-out.ts). */
  signOut: async () => (await clerk()).signOut(() => undefined),
  /**
   * Makes this Clerk Organization the session's active one (the next page load shows its workspace). setActive tells
   * Clerk's server only while the window has focus; without touch() the next page load would go back to no team.
   */
  openOrganization: async (orgId: string) => {
    const instance = await clerk();
    await instance.setActive({ organization: orgId });
    await instance.session?.touch();
  },
};

export type { SignInMode } from "./clerk-sign-in";
