import { loadClerk } from "./load-clerk";
import { prepareEmailCode } from "./prepare-email-code";
import type { SignInMode } from "./sign-in-types";

/** Sends another code for the sign-in or sign-up that is under way. */
export async function resendCode(mode: SignInMode): Promise<void> {
  const { client } = await loadClerk();
  await (mode === "sign-up"
    ? client.signUp.prepareEmailAddressVerification({ strategy: "email_code" })
    : prepareEmailCode(client.signIn));
}
