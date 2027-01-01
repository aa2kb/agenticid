type ProblemStatus = 400 | 401 | 403 | 404 | 409 | 413 | 416 | 422 | 428 | 429 | 503;

/** A refusal the API answers with `{ error: { code, message } }`. Thrown by the services, turned into JSON in app.ts. */
export class ApiProblem extends Error {
  readonly status: ProblemStatus;
  readonly code: string;

  constructor(status: ProblemStatus, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export const forbidden = (): ApiProblem =>
  new ApiProblem(403, "forbidden", "This key is not allowed to do that");
export const notFound = (): ApiProblem => new ApiProblem(404, "not_found", "Not found");
