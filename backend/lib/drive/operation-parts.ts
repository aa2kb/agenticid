/** What the operations of the Drive API share. */
import { json } from "../api/route";
import { errorBody } from "../api/schemas";

export const TAGS = ["Drive"];
export const NOT_READY = {
  503: json(
    errorBody,
    "The drive's storage is not ready or not configured (`drive_not_ready`, `storage_unavailable`)",
  ),
};
