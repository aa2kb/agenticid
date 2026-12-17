/** Clerk publishable key, baked in at build time (dev: scripts/dev.sh from the Clerk CLI; production: GitHub variable). */
export function clerkPublishableKey(env: Record<string, string | undefined> = import.meta.env): string {
  const key = env.VITE_CLERK_PUBLISHABLE_KEY?.trim();
  if (!key) throw new Error("VITE_CLERK_PUBLISHABLE_KEY is not set (scripts/dev.sh loads it from the Clerk CLI)");
  return key;
}
