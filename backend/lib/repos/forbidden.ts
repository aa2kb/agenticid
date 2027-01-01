import { ApiProblem } from "../api/problem";

/** The refusal of something the caller's role does not allow. */
export const forbidden = (message: string): ApiProblem => new ApiProblem(403, "forbidden", message);
