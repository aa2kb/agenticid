import { ApiProblem } from "../api/problem";

/** Whether a refusal means "the item is not there for this asker". */
export const isMissing = (error: unknown): error is ApiProblem =>
  error instanceof ApiProblem && (error.status === 404 || error.status === 403);
