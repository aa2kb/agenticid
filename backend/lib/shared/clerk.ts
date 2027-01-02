import { loadClerk } from "@/lib/sign-in/load-clerk";

/**
 * The current session token for `Authorization: Bearer`, or null when signed out. On a fresh page load a file
 * preview can start before clerk-js has loaded, so this waits for it and fails when Clerk never loads.
 * Every other Clerk call in the app goes through backend/lib/shared/auth-client.ts.
 */
export async function getSessionToken(): Promise<string | null> {
  const instance = await loadClerk();
  return (await instance.session?.getToken()) ?? null;
}
