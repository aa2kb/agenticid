import type { ClientResource } from "@clerk/shared/types";

import { activateSession } from "./activate-session";
import { clerkErrorMessage } from "./clerk-error-message";
import { loadClerk } from "./load-clerk";
import { LOST_ATTEMPT } from "./messages";
import type { SignInMode, VerifyResult } from "./sign-in-types";

type Attempt = { mode: SignInMode; code: string };

const isLostAttempt = (error: unknown): boolean =>
  /No sign[ -]?(in|up) attempt was found/i.test(clerkErrorMessage(error));

/** Gives Clerk the code. The answer has the new session, or is null for a new account that still needs a name. */
async function attemptCode(
  { signIn, signUp }: ClientResource,
  { mode, code }: Attempt,
): Promise<{ createdSessionId: string | null } | null> {
  if (mode === "sign-in") return signIn.attemptFirstFactor({ strategy: "email_code", code });
  const result = await signUp.attemptEmailAddressVerification({ code });
  return result.status === "complete" ? result : null;
}

/** Checks the code. A new account without a name is not signed in yet: it continues with saveName(). */
export async function verifyCode(mode: SignInMode, code: string): Promise<VerifyResult> {
  const { client } = await loadClerk();
  const result = await attemptCode(client, { mode, code }).catch((error: unknown) => {
    throw isLostAttempt(error) ? new Error(LOST_ATTEMPT) : error;
  });
  if (!result) return "needs-name";
  await activateSession(result.createdSessionId);
  return "signed-in";
}
