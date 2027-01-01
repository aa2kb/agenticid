/** A refusal the API answers with `{ error: { code, message } }`. Thrown by the services, turned into JSON in app.ts. */
export class ApiProblem extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404 | 409 | 413 | 416 | 422 | 428 | 429 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

export const forbidden = () =>
  new ApiProblem(403, "forbidden", "This key is not allowed to do that");
export const notFound = () => new ApiProblem(404, "not_found", "Not found");
