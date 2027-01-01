import { request } from "../../../support/app";

/** Preserve the raw response, including an empty notification acknowledgement. */
export async function rpc(
  key: string | undefined,
  message: unknown,
): Promise<{ status: number; body: unknown }> {
  const response = await request("/mcp", {
    method: "POST",
    bearer: key,
    body: JSON.stringify(message),
    headers: { "content-type": "application/json" },
  });
  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : null;
  return { status: response.status, body };
}
