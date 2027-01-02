/**
 * A workspace with a manager and workers holding real test keys, and two ways to drive the same operations:
 * the HTTP API (`/v1`) and the real CLI (cli/main.ts) wired to that same app in process. Both return the same
 * normalized outcome, so one scenario proves they agree.
 */
import { z } from "zod";

import { ensureAllAgents } from "@/server/teams/ensure-all-agents";

import { runCommandLine as run } from "../../../cli/src/main";
import type { Io } from "../../../cli/src/types";
import { request, TEST_ORIGIN } from "./app";
import { newWorld } from "./new-world";
import type { Person, World } from "./new-world";

export type { Person, World } from "./new-world";

/** The world with every member in the team of all agents. */
export async function seedWorld(): Promise<World> {
  const world = await newWorld();
  await ensureAllAgents(world.workspaceId);
  return world;
}

/** What an operation did, the same shape from either interface. */
export type Outcome = { ok: boolean; code: string | null; data: unknown };

const refusal = z.object({ error: z.object({ code: z.string() }) });

/** An API call: the person, the method, then the path and what to send. */
export async function api(
  who: Person | { key: string },
  method: string,
  ...[path, body]: readonly [path: string, body?: unknown]
): Promise<Outcome & { status: number }> {
  const sent = body === undefined ? undefined : JSON.stringify(body);
  const res = await request(path, {
    bearer: who.key,
    method: method === "GET" ? undefined : (method as "POST"),
    body: sent,
    headers: sent === undefined ? undefined : { "content-type": "application/json" },
  });
  const isJson = res.headers.get("content-type")?.includes("json") === true;
  const data: unknown = isJson ? await res.json() : null;
  const code = res.ok ? null : (refusal.safeParse(data).data?.error.code ?? `http_${res.status}`);
  return { status: res.status, ok: res.ok, code, data };
}

const cliFailure = z.object({
  error: z.looseObject({ code: z.string(), message: z.string() }).optional(),
});

/** What the CLI sends over the network, answered by the app in this process. */
async function appFetch(
  input: string | URL | Request,
  { method, body, headers }: RequestInit = {},
): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  const given = Object.fromEntries(new Headers(headers));
  const type: Record<string, string> =
    body === undefined ? {} : { "content-type": "application/json" };
  return request(url.pathname + url.search, {
    bearer: given.authorization?.replace("Bearer ", ""),
    method: method === "GET" ? undefined : (method as "POST" | undefined),
    body: body as string | undefined,
    headers: { ...given, ...type },
  });
}

/** The CLI's surroundings: one key, no files, no terminal, and what it prints collected in two lists. */
function commandLineIo(key: string, out: string[], err: string[]): Io {
  return {
    env: { AGENTICID_API_KEY: key, AGENTICID_API_URL: TEST_ORIGIN },
    tty: false,
    stdin: async () => "",
    secret: async () => null,
    out: (text) => void out.push(text),
    bytes: () => {},
    err: (text) => void err.push(text),
    configDir: "/cfg",
    readFile: async () => {
      throw Object.assign(new Error("No such file"), { code: "ENOENT" });
    },
    writeFile: async () => {},
    fetch: appFetch,
  };
}

/** One CLI command line against the same app. Output is parsed JSON; an error is the JSON on stderr. */
export async function cli(
  who: { key: string },
  ...argv: string[]
): Promise<Outcome & { exit: number }> {
  const out: string[] = [];
  const err: string[] = [];
  const exit = await run(argv, commandLineIo(who.key, out, err));
  if (exit === 0) {
    const shown = out.join("");
    const data: unknown = shown === "" ? null : JSON.parse(shown);
    return { exit, ok: true, code: null, data };
  }
  const failed = cliFailure.parse(JSON.parse(err.join("") || "{}"));
  const error = failed.error ?? { code: `exit_${exit}`, message: "" };
  return { exit, ok: false, code: error.code, data: { error } };
}

/** What one CLI command line prints on a terminal: text for a person instead of JSON. */
export async function cliText(who: { key: string }, ...argv: string[]): Promise<string> {
  const out: string[] = [];
  await run(argv, { ...commandLineIo(who.key, out, []), tty: true });
  return out.join("");
}
