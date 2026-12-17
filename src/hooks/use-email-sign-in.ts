import { useState } from "react";
import { authClient, hasProfile, type SignInMode } from "@/lib/auth-client";
import { clerkErrorMessage } from "@/lib/clerk";

export type SignInStep = "email" | "code" | "name" | "done";

/** Minutes a Clerk email code stays valid. */
export const CODE_MINUTES = 10;

/** Picks the current step: the session decides once signed in; before that a new account asks for a name
 * after its code, and a sent code shows the code step. While the session loads, the email step shows. */
export function signInStep(pending: boolean, user: Parameters<typeof hasProfile>[0], codeSentTo: string | null, needsName = false): SignInStep {
  if (!pending && user) return hasProfile(user) ? "done" : "name";
  if (needsName) return "name";
  return codeSentTo ? "code" : "email";
}

/** The step on screen. While leaving ("done") the last step stays put, so nothing flashes. */
export function shownStep(step: SignInStep, firstName: string, codeSentTo: string | null): Exclude<SignInStep, "done"> {
  if (step !== "done") return step;
  if (firstName.trim()) return "name";
  return codeSentTo ? "code" : "email";
}

/** Email-code sign-in (Clerk): send a code, verify it, then ask for a name when the account is new. */
export function useEmailSignIn(initialEmail = "") {
  const session = authClient.useSession();
  const status = authClient.useStatus();
  const [email, setEmail] = useState(initialEmail);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [mode, setMode] = useState<SignInMode>("sign-in");
  const [needsName, setNeedsName] = useState(false);
  const [pending, setPending] = useState<"send" | "verify" | "resend" | "name" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(kind: NonNullable<typeof pending>, action: () => Promise<void>) {
    setPending(kind);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(clerkErrorMessage(e));
    } finally {
      setPending(null);
    }
  }

  const address = email.trim().toLowerCase();
  const sendCode = () =>
    run("send", async () => {
      setMode(await authClient.signIn.sendCode(address));
      setCodeSentTo(address);
    });
  const verify = (code: string) =>
    run("verify", async () => {
      if ((await authClient.signIn.verifyCode(mode, code)) === "needs-name") setNeedsName(true);
    });
  const resend = () => codeSentTo && run("resend", () => authClient.signIn.resendCode(mode));
  const saveName = () => run("name", () => authClient.signIn.saveName(firstName, lastName));
  const changeEmail = () => {
    setCodeSentTo(null);
    setNeedsName(false);
    setError(null);
  };

  const step = signInStep(session.isPending, session.data?.user, codeSentTo, needsName);

  return {
    step,
    status,
    /** The step on screen: while leaving ("done"), the last step stays put. */
    shownStep: shownStep(step, firstName, codeSentTo),
    email,
    setEmail,
    firstName,
    setFirstName,
    lastName,
    setLastName,
    codeSentTo,
    pending,
    busy: pending !== null,
    error,
    sendCode,
    verify,
    resend,
    saveName,
    changeEmail,
  };
}
