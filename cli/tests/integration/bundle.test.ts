/** The shipped file (backend/public/agenticid.mjs): current with the source, checksummed, and working end to end against a real HTTP server. */
import { mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bundleCli } from "../../../scripts/bundle-cli";
import { hashFile } from "../../../scripts/console-files/hash-file";
import { runProgram } from "../support/run-program";
import { splitCommand } from "../support/split-command";
import { startKeyServer } from "../support/start-key-server";
import type { KeyServer } from "../support/start-key-server";

const FILE = join(import.meta.dirname, "../../../backend/public/agenticid.mjs");
const KEY = "ia_live_bundlekey";

it("equals a fresh build of the source (run `pnpm run build:cli` after changing cli/)", async () => {
  expect(await readFile(FILE, "utf8")).toBe(await bundleCli());
});

it("has a published checksum that matches and begins with a node shebang", async () => {
  const code = await readFile(FILE, "utf8");
  expect(code.startsWith("#!/usr/bin/env node\n")).toBe(true);
  expect(await readFile(`${FILE}.sha256`, "utf8")).toBe(`${hashFile(code)}  agenticid.mjs\n`);
  expect((await stat(FILE)).mode & 0o111).not.toBe(0);
});

describe("run with node", () => {
  let api: KeyServer;
  let home = "";

  beforeAll(async () => {
    api = await startKeyServer(KEY);
    home = await mkdtemp(join(tmpdir(), "agenticid-cli-"));
  });
  afterAll(async () => {
    api.server.close();
    await rm(home, { recursive: true });
  });

  const runCli = (line: string, env: NodeJS.ProcessEnv = {}): ReturnType<typeof runProgram> => {
    const folders = { HOME: home, XDG_CONFIG_HOME: join(home, "cfg") };
    return runProgram([FILE, ...splitCommand(line)], {
      cwd: home,
      env: { PATH: process.env.PATH, ...folders, AGENTICID_API_URL: api.url, ...env },
    });
  };

  it("logs in, keeps the key private in ~/.agenticid/config.yaml, and signs later calls with it, even from the home folder", async () => {
    const login = await runCli(`login --workspace acme --agent ag_1 --key ${KEY}`);
    expect(login.code).toBe(0);
    const folder = join(home, ".agenticid");
    expect((await stat(folder)).mode & 0o777).toBe(0o700);
    expect((await stat(join(folder, "config.yaml"))).mode & 0o777).toBe(0o600);
    expect(await readFile(join(folder, "config.yaml"), "utf8")).toContain("ag_1:");
    // The working folder is home, where .agenticid is the config folder: it must not count as a folder selection.
    const whoami = await runCli("whoami --agent ag_1");
    expect(whoami.code).toBe(0);
    expect(JSON.parse(whoami.out)).toHaveProperty("agent.displayName", "Ada");
    expect(api.calls.at(-1)).toMatchObject({ path: "/v1/me", auth: `Bearer ${KEY}` });
    expect(api.calls.at(-1)?.agent).toMatch(/^agenticid-cli\/\d/u);
  });

  it("exits 2 with JSON on stderr for a wrong key, and 4 when nothing answers", async () => {
    const wrong = await runCli("whoami", { AGENTICID_API_KEY: "ia_live_wrong" });
    expect(wrong.code).toBe(2);
    expect(JSON.parse(wrong.err)).toHaveProperty("error.code", "invalid_key");
    const down = await runCli("whoami", { AGENTICID_API_URL: "http://127.0.0.1:9" });
    expect(down.code).toBe(4);
  });
});
