import { SIGN_IN_PATH } from "@/lib/brand";

/** Sign-in URL that pre-fills the email field. */
export const signInWithEmailPath = (email: string): string =>
  `${SIGN_IN_PATH}?${new URLSearchParams({ email }).toString()}`;
