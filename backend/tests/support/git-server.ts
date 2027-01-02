/**
 * Real Git for the repository tests: the Artifacts simulator that ships with wrangler as storage, an HTTP server in
 * front of the app so the `git` program can talk to `/git/…`, and a way to run `git` with one token.
 */
import { execFile } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { arrayBuffer } from "node:stream/consumers";

import { getPlatformProxy } from "wrangler";

import type { RepoStorage } from "@/server/repos/storage-types";

import { request } from "./app";

/** Repository storage kept in a temporary folder until `close`. */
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

/** What the app gets from the request: everything but what belongs to this connection. */
function forwardedHeaders(req: IncomingMessage): Record<string, string> {
  const own = new Set(["host", "content-length", "connection", "transfer-encoding"]);
  return Object.fromEntries(
    Object.entries(req.headers).filter(
      (header): header is [string, string] => !own.has(header[0]) && typeof header[1] === "string",
    ),
  );
}

async function answer(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const sent = await arrayBuffer(req);
  const get = req.method === "GET";
  const response = await request(req.url!, {
    method: get ? undefined : (req.method as "POST"),
    body: get ? undefined : new Uint8Array(sent),
    headers: forwardedHeaders(req),
  });
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(new Uint8Array(await response.arrayBuffer()));
}

/** A failure inside the app becomes a 500 whose text `git` shows, so the failing test says why. */
async function answerOrFail(req: IncomingMessage, res: ServerResponse): Promise<void> {
  try {
    await answer(req, res);
  } catch (error) {
    res.writeHead(500);
    res.end(String(error));
  }
}

/** The app's `/git/…` on a real local port. Returns the address to clone from. */
export async function gitHttpServer(): Promise<{ url: string; server: Server }> {
  const server = createServer((req, res) => void answerOrFail(req, res));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server };
}

/** How a `git` run ended and everything it printed. */
export type GitResult = { ok: boolean; output: string };

function gitEnv(home: string, token: string | null): Record<string, string> {
  return {
    PATH: String(import.meta.env.PATH),
    HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_CONFIG_GLOBAL: "/dev/null",
    GIT_TERMINAL_PROMPT: "0",
    GIT_AUTHOR_NAME: "Test Author",
    GIT_AUTHOR_EMAIL: "author@example.com",
    GIT_COMMITTER_NAME: "Test Author",
    GIT_COMMITTER_EMAIL: "author@example.com",
    REPO_TEST_TOKEN: token ?? "",
  };
}

const TOKEN_HELPER =
  'credential.helper=!f() { echo username=git; echo "password=$REPO_TEST_TOKEN"; }; f';

/** Runs the real `git` with nothing from this computer's configuration; `token` answers the password prompt. */
export function git(cwd: string, token: string | null, ...args: string[]): Promise<GitResult> {
  const helper = token === null ? [] : ["-c", TOKEN_HELPER];
  return new Promise((resolve) => {
    execFile(
      "git",
      ["-c", "credential.helper=", ...helper, ...args],
      { cwd, env: gitEnv(cwd, token), timeout: 30_000 },
      (error, stdout, stderr) => {
        resolve({ ok: !error, output: `${stdout}${stderr}` });
      },
    );
  });
}
