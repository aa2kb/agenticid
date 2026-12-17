import { authClient } from "@/lib/auth-client";
import { SIGN_OUT_PATH } from "@/lib/brand";
import { loadPage } from "@/lib/navigate";

/** Signs out of Clerk, then loads /sign-out: a full load that clears the session cookies the server reads, and shows sign-in. */
export function useSignOut() {
  return async () => {
    await authClient.signOut();
    loadPage(SIGN_OUT_PATH);
  };
}
