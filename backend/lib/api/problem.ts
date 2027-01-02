type ProblemStatus = 400 | 401 | 403 | 404 | 409 | 413 | 416 | 422 | 428 | 429 | 503;

/** A refusal the API answers with `{ error: { code, message } }`. Thrown by the services, turned into JSON in on-api-error.ts. */
export class ApiProblemError extends Error {
  override readonly name = "ApiProblemError";
  readonly status: ProblemStatus;
  readonly code: string;

  constructor(status: ProblemStatus, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
