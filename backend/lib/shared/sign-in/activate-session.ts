import { loadClerk } from "./load-clerk";

/** Signs this browser in to the session that Clerk made, or fails when it made none. */
export async function activateSession(sessionId: string | null): Promise<void> {
  if (!sessionId) throw new Error("Sign-in did not finish. Try again.");
  const instance = await loadClerk();
  await instance.setActive({ session: sessionId });
}
