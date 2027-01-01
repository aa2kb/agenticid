import type { ApiRequest } from "../api/api-request";
import { writeJson } from "../output/write-json";
import type { Context } from "../types";
import { sendAsMember } from "./send-as-member";

/**
 * Reads a part of the workspace, or changes it when there is a body, and prints the answer. Without a saved key it goes
 * through the session of a signed-in member, if there is one.
 */
export async function callWorkspace(context: Context, part: string, body?: object): Promise<void> {
  const method = body === undefined ? "GET" : "PATCH";
  const isMember = context.key === null && Boolean(context.io.env.AGENTICID_SESSION_TOKEN);
  const answer = isMember
    ? await sendAsMember(context, { method, path: `/api/workspace/${part}`, body })
    : await sendWithKey(context, { method, path: `/v1/workspace/${part}`, body });
  context.io.out(writeJson(answer));
}

async function sendWithKey(context: Context, request: ApiRequest): Promise<unknown> {
  const response = await context.send(request);
  return response.json();
}
