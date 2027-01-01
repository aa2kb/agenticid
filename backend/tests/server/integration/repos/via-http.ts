import { expect } from "vitest";
import { z } from "zod";

import { request, TEST_ORIGIN } from "../../../support/app";
import { api } from "../../../support/teams-world";
import type { Actor, Outcome, Surface } from "./surface";

const failure = z.object({ error: z.object({ code: z.string() }) });

async function download(who: Actor, url: string, file: string): Promise<Outcome> {
  const response = await request(url, {
    cookie: who.cookie,
    bearer: who.key,
    headers: { range: "bytes=0-2" },
  });
  if (!response.ok) {
    return {
      ok: false,
      code: failure.parse(await response.json()).error.code,
      data: null,
    };
  }
  expect(response.status).toBe(206);
  expect(await response.text()).toBe("# W");
  expect(response.headers.get("content-security-policy")).toContain("sandbox");
  return { ok: true, code: null, data: { file } };
}
const query = (values: Record<string, string | undefined>): string => {
  const params = new URLSearchParams(
    Object.entries(values).filter((entry): entry is [string, string] => entry[1] !== undefined),
  );
  return params.size > 0 ? `?${params}` : "";
};

/** The HTTP API and the console API are the same paths under /v1 and /api. */
function http(
  prefix: "/v1" | "/api",
  send: (
    who: Actor,
    method: "GET" | "POST" | "PATCH" | "DELETE",
    request: { url: string; body?: unknown },
  ) => Promise<Outcome>,
): Surface {
  const repo = (id: string): string => `${prefix}/repos/${id}`;
  return {
    list: (who, scope) => send(who, "GET", { url: `${prefix}/repos${query({ scope })}` }),
    create: (who, name, description) =>
      send(who, "POST", {
        url: `${prefix}/repos`,
        body: {
          name,
          ...(description !== undefined && description.length > 0 ? { description } : {}),
        },
      }),
    get: (who, id) => send(who, "GET", { url: repo(id) }),
    connect: (who, id) => send(who, "GET", { url: `${repo(id)}/connection` }),
    branches: (who, id) => send(who, "GET", { url: `${repo(id)}/branches` }),
    files: (who, id, ref) => send(who, "GET", { url: `${repo(id)}/files${query({ ref })}` }),
    content: (who, id, file) => download(who, `${repo(id)}/content${query({ path: file })}`, file),
    file: (who, id, file) => send(who, "GET", { url: `${repo(id)}/file${query({ path: file })}` }),
    commits: (who, id) => send(who, "GET", { url: `${repo(id)}/commits` }),
    commit: (who, id, sha) => send(who, "GET", { url: `${repo(id)}/commits/${sha}` }),
    access: (who, id) => send(who, "GET", { url: `${repo(id)}/access` }),
    candidates: (who, id) => send(who, "GET", { url: `${repo(id)}/access/candidates` }),
    grant: (who, id, grant) => send(who, "POST", { url: `${repo(id)}/access`, body: grant }),
    update: (who, id, { grantId, role }) =>
      send(who, "PATCH", { url: `${repo(id)}/access/${grantId}`, body: { role } }),
    revoke: (who, id, grantId) => send(who, "DELETE", { url: `${repo(id)}/access/${grantId}` }),
    tokens: (who, id) => send(who, "GET", { url: `${repo(id)}/tokens` }),
    mint: (who, id, { scope, expiresIn }) =>
      send(who, "POST", {
        url: `${repo(id)}/tokens`,
        body: {
          scope,
          ...(expiresIn === undefined ? {} : { expiresIn }),
        },
      }),
    unmint: (who, id, tokenId) => send(who, "DELETE", { url: `${repo(id)}/tokens/${tokenId}` }),
    activity: (who, id) => send(who, "GET", { url: `${repo(id)}/activity` }),
  };
}

/** Send requests with the agent API key. */
export const viaApi = http("/v1", (who, method, { url, body }) => api(who, method, url, body));

/** Send requests with the person’s session and console origin. */
export const viaConsole = http("/api", async (who, method, { url, body }) => {
  const response = await request(url, {
    cookie: who.cookie,
    method: method === "GET" ? undefined : method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      origin: TEST_ORIGIN,
      ...(body === undefined ? {} : { "content-type": "application/json" }),
    },
  });
  const data: unknown = await response.json();
  return { ok: response.ok, code: response.ok ? null : failure.parse(data).error.code, data };
});
