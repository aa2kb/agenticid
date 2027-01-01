import { api } from "../../../support/teams-world";

/** What an agent can really do in a drive: open it, and add a folder to it. */
export async function driveReach(
  who: { key: string },
  drive: string,
): Promise<"none" | "read" | "write"> {
  const opened = await api(who, "GET", `/v1/drives/${drive}/nodes`);
  const added = await api(who, "POST", `/v1/drives/${drive}/folders`, {
    name: crypto.randomUUID(),
  });
  if (opened.status !== 200) {
    if (added.ok) throw new Error("A folder was added to a drive that cannot be opened");
    return "none";
  }
  return added.status === 201 ? "write" : "read";
}
