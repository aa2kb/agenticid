import { ApiProblem } from "../api/problem";

/** The 400 for one field of an event, a list or a task that cannot be used as sent. */
export const invalidField = (field: string, message: string): ApiProblem =>
  new ApiProblem(400, "invalid_request", `${field}: ${message}`);
