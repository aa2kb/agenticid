import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken, signIn } from "../../../support/clerk";
import type { TestUser } from "../../../support/clerk";
import { uniqueName } from "../../../support/unique-name";

type TeamOwner = {
  who: TestUser;
  slug: string;
  id: string;
  admin: string;
  member: string;
  noRole: string;
};
const made = z.object({ workspace: z.looseObject({ id: z.string(), orgId: z.string() }) });

/** A person with a workspace of their own, and a session token for each role in it. */
export async function teamOwner(): Promise<TeamOwner> {
  const id = uniqueName("");
  const who = signIn(`owner${id}@example.com`, "Ada", "Lovelace");
  const slug = `orchard-team-${id}`;
  const response = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Team ${id}`, slug }),
    headers: { origin: TEST_ORIGIN, "content-type": "application/json" },
  });
  const { workspace } = made.parse(await response.json());
  const token = (role: { rol?: string }): string =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: workspace.orgId, ...role },
    });
  return {
    who,
    slug,
    id: workspace.id,
    admin: token({ rol: "admin" }),
    member: token({ rol: "member" }),
    noRole: token({}),
  };
}
