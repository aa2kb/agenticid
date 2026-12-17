/** Standard JSON error body returned by the API. */
export type ApiError = { error: { code: string; message: string } };

export function apiError(code: string, message: string): ApiError {
  return { error: { code, message } };
}
