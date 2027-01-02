import { findInClerk } from "./find-in-clerk";

type Listing = { has: (id: string) => boolean };

/** The known ids that a listing lacks. Each is asked for by itself: one that Clerk still has makes the listing incomplete. */
export async function confirmMissing(
  kind: "user" | "organization",
  { known, listed }: { known: readonly string[]; listed: Listing },
  request: (id: string) => Promise<{ id: string }>,
): Promise<string[]> {
  const missing: string[] = [];
  for (const id of known) {
    if (listed.has(id)) continue;
    if (await findInClerk(id, async () => request(id))) {
      throw new Error(`Missing ${kind} in snapshot`);
    }
    missing.push(id);
  }
  return missing;
}
