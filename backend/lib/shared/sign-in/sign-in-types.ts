/**
 * Email-code sign-in that also signs people up (Clerk custom flow):
 * known email → sign-in with a code; new email → sign-up with a code, then first and last name.
 * Where Clerk restricts sign-up, a new email gets NO_ACCOUNT instead.
 */
export type SignInMode = "sign-in" | "sign-up";

/** After the code: signed in, or a new account that still needs a name. */
export type VerifyResult = "signed-in" | "needs-name";
