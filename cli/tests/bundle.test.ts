/** The shipped file (backend/public/agenticid.mjs): current with the source, checksummed, and working end to end against a real HTTP server. */
import { execFile } from "node:child_process";
import { mkdtemp, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { bundleCli } from "../../scripts/bundle-cli";
import { hashFile } from "../../scripts/console-files/hash-file";

const exec = promisify(execFile);
const FILE = join(import.meta.dirname, "../../backend/public/agenticid.mjs");
const KEY = "ia_live_bundlekey";

describe("the shipped CLI file", () => {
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
    let server: Server;
    let url = "";
    let home = "";
    const seen: { path: string; auth: string | undefined; agent: string | undefined }[] = [];

    beforeAll(async () => {
      server = createServer((req, res) => {
        seen.push({
          path: req.url ?? "",
          auth: req.headers.authorization,
          agent: req.headers["user-agent"],
        });
        res.setHeader("content-type", "application/json");
        if (req.headers.authorization !== `Bearer ${KEY}`) {
          res.statusCode = 401;
          return void res.end(
            JSON.stringify({ error: { code: "invalid_key", message: "That key is not valid" } }),
          );
        }
        res.end(
          JSON.stringify({
            agent: {
              id: "ag_1",
              displayName: "Ada",
              address: "ada@mail.agenticid.cloud",
              status: "active",
            },
            scopes: ["mail:self"],
          }),
        );
      });
      await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
      url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
      home = await mkdtemp(join(tmpdir(), "agenticid-cli-"));
    });
    afterAll(() => void server.close());

    const cli = (args: string[], env: Record<string, string> = {}) =>
      exec(process.execPath, [FILE, ...args], {
        cwd: home,
        env: {
          PATH: process.env.PATH,
          HOME: home,
          XDG_CONFIG_HOME: join(home, "cfg"),
          AGENTICID_API_URL: url,
          ...env,
        },
      }).then(
        (r) => ({ code: 0, out: r.stdout, err: r.stderr }),
        (error: { code: number; stdout: string; stderr: string }) => ({
          code: error.code,
          out: error.stdout,
          err: error.stderr,
        }),
      );

    it("logs in, keeps the key private in ~/.agenticid/config.yaml, and signs later calls with it, even from the home folder", async () => {
      const login = await cli(["login", "--workspace", "acme", "--agent", "ag_1", "--key", KEY]);
      expect(login.code).toBe(0);
      const dir = join(home, ".agenticid");
      expect((await stat(dir)).mode & 0o777).toBe(0o700);
      expect((await stat(join(dir, "config.yaml"))).mode & 0o777).toBe(0o600);
      expect(await readFile(join(dir, "config.yaml"), "utf8")).toContain("ag_1:");
      // The working folder is home, where .agenticid is the config folder: it must not count as a folder selection.
      const me = await cli(["whoami", "--agent", "ag_1"]);
      expect(me.code).toBe(0);
      expect(JSON.parse(me.out).agent.displayName).toBe("Ada");
      expect(seen.at(-1)).toMatchObject({ path: "/v1/me", auth: `Bearer ${KEY}` });
      expect(seen.at(-1)!.agent).toMatch(/^agenticid-cli\/\d/);
    });

    it("exits 2 with JSON on stderr for a wrong key, and 4 when nothing answers", async () => {
      const wrong = await cli(["whoami"], { AGENTICID_API_KEY: "ia_live_wrong" });
      expect(wrong.code).toBe(2);
      expect(JSON.parse(wrong.err).error.code).toBe("invalid_key");
      const down = await cli(["whoami"], { AGENTICID_API_URL: "http://127.0.0.1:9" });
      expect(down.code).toBe(4);
    });
  });
});
