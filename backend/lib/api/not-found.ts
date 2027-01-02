import { ApiProblemError } from "./problem";

/** The refusal for what does not exist, and for what the caller may not know about. */
export const notFound = (): ApiProblemError => new ApiProblemError(404, "not_found", "Not found");
