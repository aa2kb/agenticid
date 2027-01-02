import { ApiProblemError } from "./problem";

/** The refusal of a key that may not do what it asked for. */
export const forbidden = (): ApiProblemError =>
  new ApiProblemError(403, "forbidden", "This key is not allowed to do that");
