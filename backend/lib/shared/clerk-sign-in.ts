/**
 * Email-code sign-in that also signs people up (Clerk custom flow, kit README "Auth"):
 * known email → sign-in with a code; new email → sign-up with a code, then first and last name.
 * Where Clerk restricts sign-up (production until M5), a new email gets NO_ACCOUNT instead.
 */
import { clerk, clerkErrorCode, clerkErrorMessage } from "./clerk";

export type SignInMode = "sign-in" | "sign-up";
export const NO_ACCOUNT = "No account for this email yet. Request access to join the waiting list.";
/** Clerk lost the sign-in it was verifying (cleared cookies, or another tab of this browser signed in or out meanwhile). */
export const LOST_ATTEMPT =
  "This sign-in expired, or was changed in another tab. Send a new code, or use a different email.";
const isLostAttempt = (error: unknown): boolean =>
  /No sign[ -]?(in|up) attempt was found/i.test(clerkErrorMessage(error));

/** After the code: signed in, or a new account that still needs a name. */
export type VerifyResult = "signed-in" | "needs-name";

async function startSignIn(email: string): Promise<void> {
  const signIn = await (await clerk()).client.signIn.create({ identifier: email });
  const factor = signIn.supportedFirstFactors?.find((f) => f.strategy === "email_code");
  if (!factor || !("emailAddressId" in factor)) {
    throw new Error("Email codes are not available for this account.");
  }
  await signIn.prepareFirstFactor({
    strategy: "email_code",
    emailAddressId: factor.emailAddressId,
  });
}

async function startSignUp(email: string): Promise<void> {
  const signUp = await (await clerk()).client.signUp.create({ emailAddress: email });
  await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
}

/** Sends a code: sign-in when the email has an account, sign-up otherwise. */
export async function sendCode(email: string): Promise<SignInMode> {
  try {
    await startSignIn(email);
    return "sign-in";
  } catch (error) {
    if (clerkErrorCode(error) !== "form_identifier_not_found") throw error;
    await startSignUp(email).catch((error_) => {
      throw clerkErrorCode(error_) === "sign_up_mode_restricted" ? new Error(NO_ACCOUNT) : error_;
    });
    return "sign-up";
  }
}

export async function resendCode(mode: SignInMode): Promise<void> {
  const { signIn, signUp } = (await clerk()).client;
  if (mode === "sign-up") {
    await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
    return;
  }
  const factor = signIn.supportedFirstFactors?.find((f) => f.strategy === "email_code");
  if (factor && "emailAddressId" in factor) {
    await signIn.prepareFirstFactor({
      strategy: "email_code",
      emailAddressId: factor.emailAddressId,
    });
  }
}

async function activate(sessionId: string | null): Promise<VerifyResult> {
  if (!sessionId) throw new Error("Sign-in did not finish. Try again.");
  await (await clerk()).setActive({ session: sessionId });
  return "signed-in";
}

/** Checks the code. A new account without a name is not signed in yet: it continues with saveName(). */
export async function verifyCode(mode: SignInMode, code: string): Promise<VerifyResult> {
  const { signIn, signUp } = (await clerk()).client;
  try {
    if (mode === "sign-in") {
      const result = await signIn.attemptFirstFactor({ strategy: "email_code", code });
      return activate(result.createdSessionId);
    }
    const result = await signUp.attemptEmailAddressVerification({ code });
    return result.status === "complete" ? activate(result.createdSessionId) : "needs-name";
  } catch (error) {
    throw isLostAttempt(error) ? new Error(LOST_ATTEMPT) : error;
  }
}

/** Finishes a sign-up with first and last name (Clerk requires both, clerk/config.json). */
export async function saveName(firstName: string, lastName: string): Promise<void> {
  const instance = await clerk();
  const names = { firstName: firstName.trim(), lastName: lastName.trim() };
  if (instance.user) {
    await instance.user.update(names);
    return;
  }
  const result = await instance.client.signUp.update(names);
  if (result.status !== "complete") throw new Error("Sign-up did not finish. Try again.");
  await activate(result.createdSessionId);
}
