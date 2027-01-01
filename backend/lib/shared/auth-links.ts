import { APP_PATH, APP_URL, SIGN_IN_PATH } from "@/lib/brand";
import { isRetiredAppPath, safePath } from "@/lib/safe-path";

/** The single top-right nav action: "Log in" for visitors, "Open app" (the app host's root) for signed-in users. */
export function authNavAction(isSignedIn: boolean | undefined) {
  return isSignedIn
    ? ({ name: "Open app", href: `${APP_URL}/` } as const)
    : ({ name: "Log in", href: SIGN_IN_PATH } as const);
}

/** Sign-in URL that pre-fills the email field. */
export function signInWithEmailPath(email: string): string {
  return `${SIGN_IN_PATH}?${new URLSearchParams({ email })}`;
}

/** Reads the pre-filled email back out of a sign-in query string. */
export function emailFromSearch(search: string): string | undefined {
  return new URLSearchParams(search).get("email") ?? undefined;
}

/** Where to go after signing in: a same-site path from ?redirect=, else the app. A retired /app path goes to the app root, never through /app. */
export function redirectFromSearch(search: string): string {
  const path = safePath(new URLSearchParams(search).get("redirect"));
  return path && !isRetiredAppPath(new URL(path, "https://app.invalid").pathname) ? path : APP_PATH;
}

/** The waiting list page, with the email filled in when we have one. */
export function requestAccessPath(email: string): "/request-access" | `/request-access?${string}` {
  return email ? `/request-access?${new URLSearchParams({ email })}` : "/request-access";
}
