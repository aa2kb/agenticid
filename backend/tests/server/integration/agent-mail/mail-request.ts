import { request } from "../../../support/app";

type Reply = { status: number; response: Response; data: unknown };
type Call = { key?: string | undefined; body?: unknown };

/** Preserve raw API results so isolation checks include all fields, even unexpected ones. */
export async function call(
  method: "GET" | "POST" | "PATCH",
  path: string,
  { key, body }: Call = {},
): Promise<Reply> {
  const sent = body === undefined ? undefined : JSON.stringify(body);
  const response = await request(path, {
    method: method === "GET" ? undefined : method,
    bearer: key,
    body: sent,
    headers: sent ? { "content-type": "application/json" } : undefined,
  });
  const type = response.headers.get("content-type") ?? "";
  // The tests read whatever the API sent.
  return {
    status: response.status,
    response,
    data: type.includes("json") ? await response.json() : null,
  };
}
