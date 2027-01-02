import { ApiProblemError } from "../api/problem";

/** The 422 for input that breaks a rule of Databases. */
export const invalidInput = (message: string, code = "invalid_input"): ApiProblemError =>
  new ApiProblemError(422, code, message);
