import { ApiProblemError } from "../api/problem";

/** The refusal of something the caller's role does not allow. */
export const forbidden = (message: string): ApiProblemError =>
  new ApiProblemError(403, "forbidden", message);
