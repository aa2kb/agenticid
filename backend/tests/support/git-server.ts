/**
 * Real Git for the repository tests: the Artifacts simulator that ships with wrangler as storage, an HTTP server in
 * front of the app so the `git` program can talk to `/git/…`, and a way to run `git` with one token.
 */
import { execFile } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";

import { getPlatformProxy } from "wrangler";

import type { RepoStorage } from "@/server/repos/storage-types";

import { request } from "./app";

export async function artifactsSimulator(): Promise<{
  storage: RepoStorage;
  close: () => Promise<void>;
}> {
  const dir = await mkdtemp(path.join(tmpdir(), "agenticid-artifacts-"));
  const config = path.join(dir, "wrangler.json");
  await writeFile(
    config,
    JSON.stringify({
      name: "repos-test",
      compatibility_date: "2026-06-01",
      artifacts: [{ binding: "ARTIFACTS", namespace: "repos-test" }],
    }),
  );
  const proxy = await getPlatformProxy<{ ARTIFACTS: RepoStorage }>({
    configPath: config,
    persist: { path: path.join(dir, "state") },
  });
  return {
    storage: proxy.env.ARTIFACTS,
    close: async () => {
      await proxy.dispose();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

/** The app's `/git/…` on a real local port. Returns the address to clone from. */
export async function gitHttpServer(): Promise<{ url: string; server: Server }> {
  const server = createServer((req, res) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const headers: Record<string, string> = {};
      for (const [name, value] of Object.entries(req.headers)) {
        if (
          !["host", "content-length", "connection", "transfer-encoding"].includes(name) &&
          typeof value === "string"
        ) {
          headers[name] = value;
        }
      }
      const get = req.method === "GET";
      const response = await request(req.url!, {
        method: get ? undefined : (req.method as "POST"),
        body: get ? undefined : new Uint8Array(Buffer.concat(chunks)),
        headers,
      });
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(Buffer.from(await response.arrayBuffer()));
    })().catch((error: unknown) => {
      console.error(error);
      res.writeHead(500);
      res.end();
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

export type GitResult = { ok: boolean; output: string };

/** Runs the real `git` with nothing from this computer's configuration; `token` answers the password prompt. */
export function git(cwd: string, token: string | null, ...args: string[]): Promise<GitResult> {
  const helper =
    token === null
      ? []
      : [
          "-c",
          'credential.helper=!f() { echo username=git; echo "password=$REPO_TEST_TOKEN"; }; f',
        ];
  const env = {
    PATH: process.env.PATH,
    HOME: cwd,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "Test Author",
    GIT_AUTHOR_EMAIL: "author@example.com",
    GIT_COMMITTER_NAME: "Test Author",
    GIT_COMMITTER_EMAIL: "author@example.com",
    REPO_TEST_TOKEN: token ?? "",
  };
  return new Promise((done) => {
    execFile(
      "git",
      ["-c", "credential.helper=", ...helper, ...args],
      { cwd, env, timeout: 30_000 },
      (error, stdout, stderr) => done({ ok: !error, output: `${stdout}${stderr}` }),
    );
  });
}
