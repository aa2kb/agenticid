import { activateSession } from "./activate-session";
import { loadClerk } from "./load-clerk";

/** Finishes a sign-up with first and last name (Clerk requires both), or renames the signed-in user. */
export async function saveName(firstName: string, lastName: string): Promise<void> {
  const { user, client } = await loadClerk();
  const names = { firstName: firstName.trim(), lastName: lastName.trim() };
  if (user) {
    await user.update(names);
    return;
  }
  const result = await client.signUp.update(names);
  if (result.status !== "complete") throw new Error("Sign-up did not finish. Try again.");
  await activateSession(result.createdSessionId);
}
