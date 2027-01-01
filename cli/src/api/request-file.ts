import type { Context } from "../types";
import type { ApiRequest } from "./api-request";

/** Downloads a file: the bytes the API answers. */
export async function requestFile(
  context: Context,
  request: Omit<ApiRequest, "accept">,
): Promise<Uint8Array> {
  const response = await context.send({ ...request, accept: "*/*" });
  return new Uint8Array(await response.arrayBuffer());
}
