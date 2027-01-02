import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";

import { apiError } from "../errors";
import { logFailure } from "../log-failure";
import { ApiProblemError } from "./problem";

/** The refusals of every API app: a thrown ApiProblemError becomes `{ error: { code, message } }`. */
export const onApiError: ErrorHandler = (error, c) => {
  if (error instanceof ApiProblemError) {
    return c.json(apiError(error.code, error.message), error.status);
  }
  // Thrown while reading the request: broken JSON (400) or another content type (415).
  if (error instanceof HTTPException && error.status < 500) {
    return c.json(
      apiError("invalid_request", "Send a JSON body with content-type application/json"),
      error.status,
    );
  }
  logFailure("An API request failed", "error")(error);
  return c.json(apiError("internal", "Something went wrong"), 500);
};
