import { request, TEST_ORIGIN } from "../../../support/app";

const JSON_HEADERS = { origin: TEST_ORIGIN, "content-type": "application/json" };

type Operation = {
  method: "GET" | "POST" | "DELETE" | "PATCH";
  body?: unknown;
  headers?: Record<string, string>;
};

/** Send a console request with the same content type and origin as the browser. */
export async function call(
  cookie: string,
  path: string,
  { method, body, headers }: Operation,
): Promise<{ status: number; ok: boolean; data: unknown }> {
  const defaults = body === undefined ? { origin: TEST_ORIGIN } : JSON_HEADERS;
  const res = await request(path, {
    cookie,
    method: method === "GET" ? undefined : method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: headers ?? (method === "GET" ? undefined : defaults),
  });
  const json = (res.headers.get("content-type") ?? "").includes("json");

  const data: unknown = json ? await res.json() : null;
  return { status: res.status, ok: res.ok, data };
}
