import { z } from "zod";

import { ApiProblemError } from "../api/problem";
import { routingLimit } from "./routing-limit";
import { routingUnavailable } from "./routing-unavailable";

const count = z.number().nullish();
const replySchema = z.object({
  success: z.boolean(),
  result: z.unknown().optional(),
  result_info: z.object({ total_pages: count, total_count: count }).nullish(),
  errors: z.array(z.object({ message: z.string().nullish() })).nullish(),
});
type Reply = z.output<typeof replySchema>;
type Call = { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: object };

/** Calls the provider's rules: `path` comes after their address. */
export type RoutingRequest = (path: string, call?: Call) => Promise<Reply>;

const TIMEOUT_MS = 6000;
const LIMIT_MESSAGE = /(?:maximum|limit|too many).*(?:rule|200)|rule.*(?:limit|maximum)/i;

const REDIRECT_CLASS = 3;
const isRedirect = ({ status }: Response): boolean => Math.floor(status / 100) === REDIRECT_CLASS;
const namesLimit = ({ errors }: Reply): boolean =>
  errors?.some(({ message }) => LIMIT_MESSAGE.test(message ?? "")) ?? false;

async function readReply(response: Response): Promise<Reply> {
  if (isRedirect(response)) throw routingUnavailable();
  const reply = replySchema.parse(await response.json());
  if (response.ok && reply.success) return reply;
  throw namesLimit(reply) ? routingLimit.refusal() : routingUnavailable();
}

/** Opens the provider's rules of one domain. Every failure answers "unavailable", except a domain that is full. */
export function routingRequest(zone: string, token: string, send: typeof fetch): RoutingRequest {
  const endpoint = `https://api.cloudflare.com/client/v4/zones/${zone}/email/routing/rules`;
  return async (path, { method = "GET", body } = {}) => {
    try {
      const response = await send(endpoint + path, {
        method,
        headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        // Never follow a redirect with the zone credential. Workers support manual mode on all compatibility dates.
        redirect: "manual",
        signal: AbortSignal.timeout(TIMEOUT_MS),
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      return await readReply(response);
    } catch (error) {
      throw error instanceof ApiProblemError ? error : routingUnavailable();
    }
  };
}
