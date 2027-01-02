import { APP_PATH } from "@/lib/brand";
import { isRetiredAppPath } from "@/lib/is-retired-app-path";
import { safePath } from "@/lib/safe-path";

/** Where to go after signing in: a same-site path from ?redirect=, else the app. A retired /app path goes to the app root, never through /app. */
export function redirectFromSearch(search: string): string {
  const path = safePath(new URLSearchParams(search).get("redirect"));
  if (path === null) return APP_PATH;
  return isRetiredAppPath(new URL(path, "https://app.invalid").pathname) ? APP_PATH : path;
}
