import { describe, expect, it } from "vitest";

import { harness } from "../../../../tests/support";
import { runCommandLine } from "../../../main";

const GRANT = ["databases", "grants", "grant", "dbs_1", "--role", "viewer"];

describe("databases grants grant", async () => {
  it.each([
    ["nobody", []],
    ["an empty agent", ["--agent", ""]],
    ["an empty person", ["--user", ""]],
    ["an empty agent next to the workspace", ["--workspace", "--agent", ""]],
    ["an empty team next to an agent", ["--agent", "ada", "--team", ""]],
  ])("shares with no one when given %s", async (_case, receiver) => {
    const terminal = harness({ env: { AGENTICID_API_KEY: "ia_test" } });
    const exit = await runCommandLine([...GRANT, ...receiver], terminal.io);
    expect(exit).toBe(1);
    expect(terminal.err()).toContain("one of them");
    expect(terminal.seen).toEqual([]);
  });
});
