import { request, TEST_ORIGIN } from "../../../support/app";

export type ConsoleReply = { status: number; ok: boolean; data: unknown };
export type ConsoleRequest = readonly [line: string, body?: unknown];

const CHANGES = ["POST", "PATCH", "PUT", "DELETE"] as const;

/** Sends `METHOD /path` with a console session, as the signed-in page does. */
export async function consoleCall(
  cookie: string,
  [line, body]: ConsoleRequest,
): Promise<ConsoleReply> {
  const [wanted, path = ""] = line.split(" ");
  const method = CHANGES.find((change) => change === wanted);
  const json = { "content-type": "application/json" };
  const response = await request(path, {
    cookie,
    method,
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: {
      ...(method === undefined ? {} : { origin: TEST_ORIGIN }),
      ...(body === undefined ? {} : json),
    },
  });
  const type = response.headers.get("content-type") ?? "";
  const data: unknown = type.includes("json") ? await response.json() : null;
  return { status: response.status, ok: response.ok, data };
}
