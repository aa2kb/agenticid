type ProblemStatus = 400 | 401 | 403 | 404 | 409 | 413 | 416 | 422 | 428 | 429 | 503;

/** A refusal the API answers with `{ error: { code, message } }`. Thrown by the services, turned into JSON in on-api-error.ts. */
export class ApiProblem extends Error {
  override readonly name = "ApiProblem";
  readonly status: ProblemStatus;
  readonly code: string;

  constructor(status: ProblemStatus, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

/** The refusal for what does not exist, and for what the caller may not know about. */
export const notFound = (): ApiProblem => new ApiProblem(404, "not_found", "Not found");
