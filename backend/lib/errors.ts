/** Standard JSON error body returned by the API. */
export type ApiError = { error: { code: string; message: string } };

/** The standard body of a refusal: a stable code for programs and a message for people. */
export function apiError(code: string, message: string): ApiError {
  return { error: { code, message } };
}
