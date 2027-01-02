import type { NotFoundHandler } from "hono";

import { apiError } from "../errors";

/** The answer of every API app to a path it does not have. */
export const apiNotFound: NotFoundHandler = (c) => c.json(apiError("not_found", "Not found"), 404);
