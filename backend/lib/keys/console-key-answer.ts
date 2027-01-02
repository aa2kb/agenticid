import type { CloudContext } from "void";

import { ApiProblemError } from "../api/problem";
import { apiError } from "../errors";

/** Turns the console key services' results and refusals into the standard JSON answer. */
export async function consoleKeyAnswer(
  c: CloudContext,
  run: () => Promise<object>,
  status: 200 | 201,
): Promise<Response> {
  try {
    const body = await run();
    c.header("cache-control", "no-store");
    return c.json(body, status);
  } catch (error) {
    if (error instanceof ApiProblemError) {
      return c.json(apiError(error.code, error.message), error.status);
    }
    throw error;
  }
}
