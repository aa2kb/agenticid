/** Turns the console key services' results and refusals into the standard JSON answer. */
import type { CloudContext } from "void";

import { ApiProblem } from "../api/problem";
import { apiError } from "../errors";

export async function consoleKeyAnswer(
  c: CloudContext,
  run: () => Promise<object>,
  status: 200 | 201,
) {
  try {
    const body = await run();
    c.header("cache-control", "no-store");
    return c.json(body, status);
  } catch (error) {
    if (error instanceof ApiProblem) {
      return c.json(apiError(error.code, error.message), error.status as 400 | 403 | 404 | 409);
    }
    throw error;
  }
}
