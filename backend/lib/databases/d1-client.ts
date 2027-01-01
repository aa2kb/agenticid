import { z } from "zod";

import { jsonBody } from "../json-body";

const envelope = z.object({
  success: z.unknown().optional(),
  errors: z.unknown().optional(),
  result: z.unknown().optional(),
});
const code = z.union([z.number(), z.string()]);
const refusals = z.array(z.object({ code, message: z.string() }));

export type D1Account = { account: string; token: string };
export type D1Answer = {
  status: number;
  /** Cloudflare says the call worked; its HTTP status is checked on its own. */
  success: boolean;
  /** Checked by the caller, for the one shape it expects. */
  result: unknown;
  /** The error text when Cloudflare refused to do this, such as "creating the database". */
  refusal: (action: string) => string;
};
export type D1Client = (path: string, body?: object) => Promise<D1Answer>;

const TIMEOUT_MS = 28_000;

async function readAnswer(response: Response): Promise<D1Answer> {
  const { status } = response;
  const parsed = envelope.safeParse(await jsonBody(response));
  const [error] = refusals.safeParse(parsed.data?.errors).data ?? [];
  const reason = error ? ` ${error.code}: ${error.message}` : "";
  return {
    status,
    success: parsed.data?.success === true,
    result: parsed.data?.result,
    refusal: (action) => `Cloudflare D1 refused ${action} (${status}${reason})`,
  };
}

/** Calls Cloudflare's D1 REST API for one account: a GET, or a POST when there is a body. */
export function d1Client({ account, token }: D1Account, deadline?: AbortSignal): D1Client {
  const base = `https://api.cloudflare.com/client/v4/accounts/${account}/d1/database`;
  const headers = { authorization: `Bearer ${token}`, "content-type": "application/json" };
  return async (path, body) => {
    const response = await fetch(`${base}${path}`, {
      ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
      headers,
      signal: deadline ?? AbortSignal.timeout(TIMEOUT_MS),
    });
    return readAnswer(response);
  };
}
