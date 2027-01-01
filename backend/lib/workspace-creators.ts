/** The creation gate (WORKSPACE_CREATORS). It fails closed: unset or empty means nobody. */
import { env } from "void/env";

/** `email` must be the verified one from the session token, never from a request body. */
export function mayCreateWorkspace(email: string | null | undefined): boolean {
  if (!email) return false;
  const allowed = (env.WORKSPACE_CREATORS ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
  return allowed.includes("*") || allowed.includes(email.toLowerCase());
}
