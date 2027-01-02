/** Reads the pre-filled email back out of a sign-in query string. */
export const emailFromSearch = (search: string): string | undefined =>
  new URLSearchParams(search).get("email") ?? undefined;
