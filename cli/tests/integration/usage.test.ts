import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { meAnswers, signedIn } from "../support/sample-agent";

it("rejects unknown commands, flags and missing arguments with exit 1 and JSON on stderr", async () => {
  for (const line of [
    "bogus",
    "mail bogus",
    "whoami --nope",
    "mail read",
    "mail list --limit abc",
    "mail read a b",
  ]) {
    const terminal = createTerminal({ env: signedIn });
    expect(await terminal.run(line), line).toBe(1);
    expect(terminal.error()).toHaveProperty("code", "usage");
    expect(terminal.out()).toBe("");
  }
});

it("takes a value that starts with a dash (an RSVP token can) as a value, and still rejects a mistyped flag", async () => {
  const dashed = "-a-value-that-starts-with-a-dash";
  const terminal = createTerminal({
    answers: { [`GET /v1/calendar/rsvp/${dashed}`]: { body: { title: "Standup" } } },
  });
  expect(await terminal.run(`calendar rsvp view ${dashed}`)).toBe(0);
  expect(terminal.seen[0]?.path).toBe(`/v1/calendar/rsvp/${dashed}`);
  const bad = createTerminal({ env: signedIn });
  expect(await bad.run("whoami -x")).toBe(1);
  expect(bad.error()).toHaveProperty("message", expect.stringContaining("Unknown flag -x"));
});

it("refuses an unencrypted API address except on this computer", async () => {
  const remote = createTerminal({ env: { ...signedIn, AGENTICID_API_URL: "http://example.com" } });
  expect(await remote.run("whoami")).toBe(1);
  expect(remote.seen).toHaveLength(0);
  const local = createTerminal({
    env: { ...signedIn, AGENTICID_API_URL: "http://localhost:8787/" },
    answers: meAnswers,
  });
  expect(await local.run("whoami")).toBe(0);
  expect(local.seen[0]?.path).toBe("/v1/me");
});
