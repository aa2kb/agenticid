import { APP_PATH, SIGN_IN_PATH } from "@/lib/brand";
import { safePath } from "@/lib/safe-path";

/** Sign-in URL that returns to `path` afterwards (same-site paths only). */
export function signInPath(path: string): string {
  const target = safePath(path) ?? APP_PATH;
  return `${SIGN_IN_PATH}?${new URLSearchParams({ redirect: target }).toString()}`;
}
