import type { SignInResource } from "@clerk/shared/types";

/** Asks Clerk to email a code for a started sign-in; false when the account cannot get one. */
export async function prepareEmailCode(signIn: SignInResource): Promise<boolean> {
  const factor = signIn.supportedFirstFactors?.find(({ strategy }) => strategy === "email_code");
  if (!factor || !("emailAddressId" in factor)) return false;
  const { emailAddressId } = factor;
  await signIn.prepareFirstFactor({ strategy: "email_code", emailAddressId });
  return true;
}
