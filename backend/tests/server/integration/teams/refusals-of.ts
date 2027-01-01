import { z } from "zod";

import { api } from "../../../support/teams-world";
import type { Crew } from "./seed-crew";

/** `METHOD /path` with `:team` and `:invitation` for the crew's own, and the body the request sends. */
export type Request = readonly [line: string, body?: unknown];
type Who = { key: string };

const refusal = z.object({ error: z.object({ code: z.string(), message: z.string() }) });

/** What the API answers: `ok`, or the status, the code and the text of the refusal. */
export async function refusalOf(crew: Crew, who: Who, [line, body]: Request): Promise<string> {
  const [method = "", path = ""] = line.split(" ");
  const url = `/v1${path.replace(":team", crew.team).replace(":invitation", crew.invitation)}`;
  const { ok, status, data } = await api(who, method, url, body);
  if (ok) return "ok";
  const { code, message } = refusal.parse(data).error;
  return `${status} ${code}: ${message}`;
}

/** Sends each request as the same caller, one after the other. */
export async function refusalsOf(
  crew: Crew,
  who: Who,
  requests: Readonly<Record<string, Request>>,
): Promise<Record<string, string>> {
  const answers: Record<string, string> = {};
  for (const [name, request] of Object.entries(requests)) {
    answers[name] = await refusalOf(crew, who, request);
  }
  return answers;
}
