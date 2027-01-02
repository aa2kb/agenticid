import { isRecord } from "@/lib/is-record";
import { jsonObject } from "@/lib/json-object";

import { CliError, EXIT } from "./types";
import type { Cooldown } from "./types";

const TOO_MANY_REQUESTS = 429;
const SIGNED_OUT = 401;

function cooldownOf(response: Response, body: Record<string, unknown>): Cooldown | undefined {
  const { nextAllowedAt, serverTime } = body;
  if (response.status !== TOO_MANY_REQUESTS) return undefined;
  if (typeof nextAllowedAt !== "string" || typeof serverTime !== "string") return undefined;
  return { nextAllowedAt, serverTime, retryAfter: Number(response.headers.get("retry-after")) };
}

/** The error the CLI shows for an answer that is not a success: the API's own words when it sent any. */
export async function apiRefusal(response: Response): Promise<CliError> {
  const body = jsonObject(await response.text());
  const { code, message } = isRecord(body.error) ? body.error : {};
  const own =
    typeof code === "string" && typeof message === "string" && code !== "" && message !== "";
  return new CliError(
    own ? code : `http_${response.status}`,
    own ? message : `The API answered ${response.status}`,
    {
      exit: response.status === SIGNED_OUT ? EXIT.signIn : EXIT.refused,
      cooldown: cooldownOf(response, body),
    },
  );
}
