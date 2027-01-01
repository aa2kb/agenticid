import type { ApiRequest } from "../api/api-request";
import { checkMemberServer } from "../sign-in/check-member-server";
import { readSessionToken } from "../sign-in/read-session-token";
import type { Context } from "../types";

/** Sends a request as a signed-in member, the way the console does. */
export async function sendAsMember(context: Context, request: ApiRequest): Promise<unknown> {
  checkMemberServer(context);
  const key = readSessionToken(context);
  const headers = { origin: new URL(context.apiUrl).origin };
  const response = await context.send({ ...request, key, headers });
  return response.json();
}
