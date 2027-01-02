import { APP_URL, SIGN_IN_PATH } from "@/lib/brand";

type NavAction =
  | { readonly name: "Open app"; readonly href: `${typeof APP_URL}/` }
  | { readonly name: "Log in"; readonly href: typeof SIGN_IN_PATH };

/** The single top-right nav action: "Log in" for visitors, "Open app" (the app host's root) for signed-in users. */
export const authNavAction = (isSignedIn: boolean | undefined): NavAction =>
  isSignedIn === true
    ? { name: "Open app", href: `${APP_URL}/` }
    : { name: "Log in", href: SIGN_IN_PATH };
