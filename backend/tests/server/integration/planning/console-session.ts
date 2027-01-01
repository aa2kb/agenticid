import { expect } from "vitest";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { sessionToken, signIn } from "../../../support/clerk";
import { uniqueName } from "../../../support/unique-name";

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

/** Create a signed-in owner and a read-only member for a fresh console workspace. */
export async function consoleSession(): Promise<{ admin: string; member: string }> {
  const id = uniqueName("");
  const who = signIn(`planning-owner${id}@example.com`, "Ada", "Lovelace");
  const res = await request("/api/workspaces", {
    cookie: who.token,
    method: "POST",
    body: JSON.stringify({ name: `Planning ${id}`, slug: `planning-${id}` }),
    headers: JSON_HEADERS,
  });

  const { workspace } = z
    .object({ workspace: z.object({ id: z.string(), orgId: z.string() }) })
    .parse(await res.json());
  const session = (rol: string): string =>
    sessionToken({
      sub: who.clerkUserId,
      email: who.email,
      first_name: "Ada",
      last_name: "Lovelace",
      o: { id: workspace.orgId, rol },
    });
  const admin = session("admin");
  for (const agent of ["ann", "bob"]) {
    expect(
      (
        await request("/api/agents", {
          cookie: admin,
          method: "POST",
          body: JSON.stringify({ firstName: agent, slug: agent }),
          headers: JSON_HEADERS,
        })
      ).status,
    ).toBe(201);
  }
  return { admin, member: session("basic_member") };
}
