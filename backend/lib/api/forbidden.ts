import { ApiProblem } from "./problem";

/** The refusal of a key that may not do what it asked for. */
export const forbidden = (): ApiProblem =>
  new ApiProblem(403, "forbidden", "This key is not allowed to do that");
