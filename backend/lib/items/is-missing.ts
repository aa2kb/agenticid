import { ApiProblemError } from "../api/problem";

/** Whether a refusal means "the item is not there for this asker". */
export const isMissing = (error: unknown): error is ApiProblemError =>
  error instanceof ApiProblemError && (error.status === 404 || error.status === 403);
