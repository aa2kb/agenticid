import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";

it("never substitutes an agent key for a member session", async () => {
  const terminal = createTerminal({ env: signedIn });
  expect(await terminal.run("console read keys")).toBe(2);
  expect(terminal.seen).toHaveLength(0);
});

it("maps section, filters, pagination and denial to the member API", async () => {
  const body = { error: { code: "forbidden", message: "Section unavailable" } };
  const terminal = createTerminal({
    env: { AGENTICID_SESSION_TOKEN: "test-session" },
    answers: { "GET /api/console": { status: 403, body } },
  });
  expect(await terminal.run("console read keys --slug test --offset 25")).toBe(3);
  expect(terminal.seen[0]).toMatchObject({
    path: "/api/console?offset=25&slug=test",
    headers: { "x-console-part": "keys", authorization: "Bearer test-session" },
  });
  expect(terminal.err()).not.toContain("test-session");
});
