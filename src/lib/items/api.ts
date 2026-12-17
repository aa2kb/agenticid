/** The browser's side of the item links API: the console routes under /api/items, acting as the signed-in person (`?agent=<slug>` for Databases and Drive). */

export type Crumb = { label: string; path: string; ref: string | null };
export type Detail = { label: string; value: string };
export type ItemArea =
  | "agents"
  | "org-chart"
  | "databases"
  | "drive"
  | "tasks"
  | "calendar"
  | "inbox";

export type Item = {
  ref: string;
  kind: string;
  id: string;
  title: string;
  subtitle: string;
  typeLabel: string;
  url: string;
  path: string;
  area: ItemArea;
  nativePath: string | null;
  parent: Crumb;
  breadcrumbs: Crumb[];
  details: Detail[];
  chips: Detail[];
  access: { read: true; comment: boolean };
};

export type ItemComment = {
  id: string;
  ref: string;
  parentId: string | null;
  author: { type: "agent" | "member"; id: string; name: string };
  body: string;
  createdAt: string;
  editedAt: string | null;
  removed: boolean;
  can: { edit: boolean; remove: boolean };
};

export type CommentsPage = {
  item: { ref: string; title: string; url: string };
  comments: ItemComment[];
  next: string | null;
  total: number;
  access: Item["access"];
};

export class ItemError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

/** What each answer means to a person. A missing item and an item you may not open read the same on purpose. */
export const NOT_AVAILABLE =
  "This item isn't available. It may have been removed, or you may no longer have access to it.";

export const itemErrorText = (error: unknown): string =>
  error instanceof ItemError
    ? error.status === 404
      ? NOT_AVAILABLE
      : error.status === 403
        ? "You can read this discussion but not add to it."
        : error.message
    : error instanceof Error
      ? error.message
      : "Something went wrong.";

async function request<T>(
  path: string,
  query: Record<string, string | null | undefined>,
  init: { method?: string; body?: unknown; signal?: AbortSignal } = {},
): Promise<T> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query))
    if (value) params.set(key, value);
  const response = await fetch(`/api/items${path}?${params}`, {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers:
      init.body === undefined
        ? undefined
        : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!response.ok) {
    let code = "error";
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as {
        error?: { code?: string; message?: string };
      };
      code = body.error?.code ?? code;
      message = body.error?.message ?? message;
    } catch {
      // Not JSON: keep the generic text.
    }
    throw new ItemError(response.status, code, message);
  }
  return (await response.json()) as T;
}

export const itemsApi = {
  resolve: (ref: string, agent: string | null, signal?: AbortSignal) =>
    request<{ item: Item }>("/resolve", { ref, agent }, { signal }).then(
      (r) => r.item,
    ),
  comments: (
    ref: string,
    agent: string | null,
    cursor?: string | null,
    signal?: AbortSignal,
  ) =>
    request<CommentsPage>(
      "/comments",
      { ref, agent, cursor, limit: "100" },
      { signal },
    ),
  add: (
    ref: string,
    agent: string | null,
    body: string,
    parentId?: string | null,
  ) =>
    request<{ comment: ItemComment }>(
      "/comments",
      { agent },
      {
        method: "POST",
        body: { ref, body, ...(parentId ? { parentId } : {}) },
      },
    ).then((r) => r.comment),
  edit: (commentId: string, ref: string, agent: string | null, body: string) =>
    request<{ comment: ItemComment }>(
      `/comments/${encodeURIComponent(commentId)}`,
      { agent },
      { method: "PATCH", body: { body, ref } },
    ).then((r) => r.comment),
  remove: (commentId: string, ref: string, agent: string | null) =>
    request<{ id: string; removed: true }>(
      `/comments/${encodeURIComponent(commentId)}`,
      { agent, ref },
      { method: "DELETE" },
    ),
};

/** The console path of an item's full page, for the signed-in app or the design preview. */
export const itemPageHref = (
  base: "/app" | "/demo" | "/preview/agentframe-app",
  ref: string,
): string =>
  `${base === "/preview/agentframe-app" ? base : "/app"}/items/${ref}`;
