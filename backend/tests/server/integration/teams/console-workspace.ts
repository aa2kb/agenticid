import { sessionToken, signIn } from "../../../support/clerk";
import { uniqueName } from "../../../support/unique-name";
import { consoleCall } from "./console-call";
import { read } from "./response";

export type ConsoleWorkspace = { id: string; orgId: string; admin: string; member: string };

/** A workspace made in the console with the agents Ann and Bob, and the sessions of an admin and a read-only member. */
export async function consoleWorkspace(): Promise<ConsoleWorkspace> {
  const name = uniqueName("");
  const who = signIn(`teams-owner${name}@example.com`, "Ada", "Lovelace");
  const made = await consoleCall(who.token, [
    "POST /api/workspaces",
    { name: `Teams ${name}`, slug: `orchard-teams-${name}` },
  ]);
  const { id, orgId } = read.workspace(made);
  const session = (rol: string): string =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: orgId, rol },
    });
  const admin = session("admin");
  for (const slug of ["ann", "bob"]) {
    const added = await consoleCall(admin, ["POST /api/agents", { firstName: slug, slug }]);
    if (added.status !== 201) throw new Error(`${slug} was not created: ${added.status}`);
  }
  return { id, orgId, admin, member: session("basic_member") };
}
