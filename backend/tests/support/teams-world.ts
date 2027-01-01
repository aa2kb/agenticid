/**
 * A workspace with a manager and workers holding real test keys, and two ways to drive the same operations:
 * the HTTP API (`/v1`) and the real CLI (cli/main.ts) wired to that same app in process. Both return the same
 * normalized outcome, so one scenario proves they agree.
 */
import { agents, apiKeys, mailboxes, workspaces } from "@schema";
import { db } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { hashKey, newKeySecret, shownPrefix } from "@/server/keys/secret";
import { ensureAllAgents } from "@/server/teams/model";

import { runCommandLine as run } from "../../../cli/src/main";
import type { Io } from "../../../cli/src/types";
import { request, TEST_ORIGIN } from "./app";

export type Person = { id: string; slug: string; key: string };
export type World = {
  workspaceId: string;
  suffix: string;
  boss: Person;
  ann: Person;
  bob: Person;
  cy: Person;
  dee: Person;
  allAgents: string;
};

const now = new Date();
let counter = 0;

export async function seedWorld(): Promise<World> {
  const name = `w${++counter}${Math.random().toString(36).slice(2, 6)}`;
  const workspaceId = `ws_${name}`;
  await db.insert(workspaces).values({
    id: workspaceId,
    slug: `${name}-co`,
    name,
    mailDomain: "mail.agenticid.cloud",
    teamUuid: crypto.randomUUID(),
    createdAt: now,
  });
  await ensureAllAgents(workspaceId);
  const person = async (slug: string, manager = false): Promise<Person> => {
    const id = `ag_${name}_${slug}`;
    const key = newKeySecret();
    await db.insert(agents).values({
      id,
      workspaceId,
      slug,
      displayName: slug[0]!.toUpperCase() + slug.slice(1),
      role: manager ? "admin" : "agent",
      permissions: manager ? "agents:write" : "",
      createdAt: now,
    });
    await db.insert(mailboxes).values({
      id: `mb_${id}`,
      workspaceId,
      agentId: id,
      address: `${slug}.${name}-co@mail.agenticid.cloud`,
      createdAt: now,
    });
    await db.insert(apiKeys).values({
      id: `key_${id}`,
      workspaceId,
      agentId: id,
      hash: await hashKey(key),
      prefix: shownPrefix(key),
      scopes: manager ? "mail:self drive:self agents:write" : "mail:self drive:self",
      createdAt: now,
    });
    return { id, slug, key };
  };
  return {
    workspaceId,
    suffix: name,
    boss: await person("boss", true),
    ann: await person("ann"),
    bob: await person("bob"),
    cy: await person("cy"),
    dee: await person("dee"),
    allAgents: allAgentsId(workspaceId),
  };
}

/** What an operation did, the same shape from either interface. */
export type Outcome = { ok: boolean; code: string | null; data: any };

/** An API call. */
export async function api(
  who: Person | { key: string },
  method: string,
  path: string,
  body?: unknown,
): Promise<Outcome & { status: number }> {
  const sent = body === undefined ? undefined : JSON.stringify(body);
  const res = await request(path, {
    bearer: who.key,
    method: method === "GET" ? undefined : (method as "POST"),
    body: sent,
    headers: sent === undefined ? undefined : { "content-type": "application/json" },
  });
  const data = (res.headers.get("content-type")?.includes("json") ? await res.json() : null) as any;
  return {
    status: res.status,
    ok: res.ok,
    code: res.ok ? null : (data?.error?.code ?? `http_${res.status}`),
    data,
  };
}

/** One CLI command line against the same app. Output is parsed JSON; an error is the JSON on stderr. */
export async function cli(
  who: { key: string },
  ...argv: string[]
): Promise<Outcome & { exit: number }> {
  const out: string[] = [];
  const err: string[] = [];
  const io: Io = {
    env: { AGENTICID_API_KEY: who.key, AGENTICID_API_URL: TEST_ORIGIN },
    tty: false,
    stdin: async () => "",
    secret: async () => null,
    out: (t) => void out.push(t),
    bytes: () => {},
    err: (t) => void err.push(t),
    configDir: "/cfg",
    readFile: async () => {
      throw Object.assign(new Error("No such file"), { code: "ENOENT" });
    },
    writeFile: async () => {},
    fetch: async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = Object.fromEntries(
        Object.entries((init?.headers ?? {}) as Record<string, string>),
      );
      const method = init?.method ?? "GET";
      return request(url.pathname + url.search, {
        bearer: headers.authorization?.replace("Bearer ", ""),
        method: method === "GET" ? undefined : (method as "POST"),
        body: init?.body as string | undefined,
        headers: { ...headers, ...(init?.body ? { "content-type": "application/json" } : {}) },
      });
    },
  };
  const exit = await run(argv, io);
  if (exit === 0) {
    return { exit, ok: true, code: null, data: out.join("") ? JSON.parse(out.join("")) : null };
  }
  const error = (JSON.parse(err.join("") || "{}") as { error?: { code: string; message: string } })
    .error ?? { code: `exit_${exit}`, message: "" };
  return { exit, ok: false, code: error.code, data: { error } };
}
