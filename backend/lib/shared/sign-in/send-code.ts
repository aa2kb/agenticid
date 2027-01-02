import { clerkErrorCode } from "./clerk-error-code";
import { loadClerk } from "./load-clerk";
import { NO_ACCOUNT } from "./messages";
import { prepareEmailCode } from "./prepare-email-code";
import type { SignInMode } from "./sign-in-types";

async function startSignIn(email: string): Promise<void> {
  const { client } = await loadClerk();
  const signIn = await client.signIn.create({ identifier: email });
  if (!(await prepareEmailCode(signIn))) {
    throw new Error("Email codes are not available for this account.");
  }
}

async function startSignUp(email: string): Promise<void> {
  const { client } = await loadClerk();
  const signUp = await client.signUp.create({ emailAddress: email });
  await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
}

/** Sends a code: sign-in when the email has an account, sign-up otherwise. */
export async function sendCode(email: string): Promise<SignInMode> {
  try {
    await startSignIn(email);
    return "sign-in";
  } catch (error) {
    if (clerkErrorCode(error) !== "form_identifier_not_found") throw error;
  }
  try {
    await startSignUp(email);
    return "sign-up";
  } catch (error) {
    throw clerkErrorCode(error) === "sign_up_mode_restricted" ? new Error(NO_ACCOUNT) : error;
  }
}
