import { ApiProblemError } from "../api/problem";

/** The refusal when another item of the folder has the same name, in any case. */
export const nameTaken = (): ApiProblemError =>
  new ApiProblemError(409, "name_taken", "Something in this folder already has that name");
