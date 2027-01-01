import { json } from "../api/route";
import type { routeWith } from "../api/route";
import { errorBody } from "../api/schemas";

/** One operation of the Databases API, with its path below `/databases`. */
export type Operation = Parameters<typeof routeWith>[2];

export const TAGS = ["Databases"];
export const NOT_READY = {
  503: json(
    errorBody,
    "The database's storage is not ready or not configured (`database_not_ready`, `databases_unavailable`, `database_unavailable`)",
  ),
};
export const VERSION = {
  428: json(
    errorBody,
    "The version (rows) or `updatedAt` (tables, fields) was not sent (`version_required`)",
  ),
  409: json(errorBody, "Someone changed it since you read it (`version_conflict`)"),
};
export const INVALID = {
  422: json(errorBody, "A value or a name is not valid; the message names the full field key"),
};
