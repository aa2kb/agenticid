import { ApiProblem } from "../api/problem";

/** The refusal when another item of the folder has the same name, in any case. */
export const nameTaken = (): ApiProblem =>
  new ApiProblem(409, "name_taken", "Something in this folder already has that name");
