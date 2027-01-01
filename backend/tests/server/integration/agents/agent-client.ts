import { request } from "../../../support/app";

type Reply = { status: number; cache: string | null; data: unknown };

type Call = {
  key?: string | undefined;
  body?: unknown;
  raw?: string | undefined;
  type?: string | undefined;
};

async function call(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  path: string,
  { key, body, raw, type = "application/json" }: Call = {},
): Promise<Reply> {
  const sent = raw ?? (body === undefined ? undefined : JSON.stringify(body));
  const response = await request(path, {
    method: method === "GET" ? undefined : method,
    bearer: key,
    body: sent,
    headers: sent === undefined ? undefined : { "content-type": type },
  });
  // The tests read whatever the API sent.
  return {
    status: response.status,
    cache: response.headers.get("cache-control"),
    data: await response.json(),
  };
}

const createAgent = (key: string, slug: string, extra: object = {}): Promise<Reply> =>
  call("POST", "/v1/agents", { key, body: { slug, displayName: slug, ...extra } });

/** Issue requests with the same body encoding and authorization as a key holder. */
export const agentClient = { call, createAgent } as const;
