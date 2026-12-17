/** The browser's side of workspace search: GET /api/search, acting as the signed-in person . */

export type SearchResult = {
  ref: string;
  kind: string;
  typeLabel: string;
  title: string;
  snippet: string;
  path: { label: string; ref: string | null; path: string }[];
  date: string | null;
  url: string;
  link: string;
};

export type SearchPage = {
  query: string;
  scope: { value: string; label: string };
  results: SearchResult[];
  next: string | null;
};

/** The areas of the scope menu; "" is every source the person may open now. */
export const SCOPES: readonly { value: string; label: string }[] = [
  { value: "", label: "All sources" },
  { value: "drive", label: "Drive" },
  { value: "inbox", label: "Inbox" },
  { value: "databases", label: "Databases" },
  { value: "tasks", label: "Tasks" },
  { value: "calendar", label: "Calendar" },
  { value: "agents", label: "Agents" },
];

export class SearchError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** What each answer means to a person. An unknown place and one you may not open read the same on purpose. */
export const searchErrorText = (error: unknown): string =>
  error instanceof SearchError
    ? error.code === "scope_not_found"
      ? "That place isn't available. It may have been removed, or you may no longer have access to it."
      : error.code === "invalid_cursor"
        ? "These results are out of date. Search again."
        : error.status === 503
          ? "Search is not available right now. Try again in a moment."
          : error.message
    : error instanceof Error
      ? error.message
      : "Something went wrong.";

export async function searchWorkspace(
  input: { query: string; scope: string; cursor?: string | null; limit?: number },
  signal?: AbortSignal,
): Promise<SearchPage> {
  const params = new URLSearchParams({ query: input.query, limit: String(input.limit ?? 20) });
  if (input.scope) params.set("scope", input.scope);
  if (input.cursor) params.set("cursor", input.cursor);
  const response = await fetch(`/api/search?${params}`, { credentials: "same-origin", signal });
  if (!response.ok) {
    let code = "error";
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: { code?: string; message?: string } };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
    } catch {
      // Not JSON: keep the generic text.
    }
    throw new SearchError(response.status, code, message);
  }
  return (await response.json()) as SearchPage;
}
