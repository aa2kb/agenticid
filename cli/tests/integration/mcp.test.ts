import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { KEY, signedIn } from "../support/sample-agent";

it("prints connection snippets with a placeholder, never the saved key unless asked", async () => {
  const terminal = createTerminal({ env: signedIn });
  expect(await terminal.run("mcp config")).toBe(0);
  expect(terminal.json()).toHaveProperty(
    "claude-code",
    'claude mcp add --transport http agenticid https://app.agenticid.cloud/mcp --header "Authorization: Bearer <your AgenticID key>"',
  );
  expect(terminal.json()).toHaveProperty("openbot.url", "https://app.agenticid.cloud/mcp");
  expect(terminal.out()).not.toContain(KEY);
  const withKey = createTerminal({ env: signedIn });
  await withKey.run("mcp config --format json --with-key");
  expect(withKey.json()).toHaveProperty(
    "json.mcpServers.agenticid.headers.Authorization",
    `Bearer ${KEY}`,
  );
  expect(await createTerminal().run("mcp config --format xml")).toBe(1);
});
