/** The browser's side of the Drive API: the console routes under /api/drives, acting as one agent (?agent=<slug>). */
import type { Candidates, Drive, DriveNode, Grant, GrantRole, Grants, Listing } from "./types";

export class DriveError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, string> = {
  drive_not_ready: "This drive's storage isn't ready yet.",
  storage_unavailable: "Drive storage isn't available right now.",
};

export const errorText = (error: unknown): string =>
  error instanceof DriveError ? (MESSAGES[error.code] ?? error.message) : error instanceof Error ? error.message : "Something went wrong.";

export function driveUrl(agent: string, path: string, query: Record<string, string | number | null | undefined> = {}): string {
  const params = new URLSearchParams({ agent });
  for (const [key, value] of Object.entries(query)) if (value !== null && value !== undefined && value !== "") params.set(key, String(value));
  return `/api/drives${path}?${params}`;
}

/** Where a file's bytes are: inline for what the server shows inline, or as a download. */
export const contentUrl = (agent: string, driveId: string, nodeId: string, download = false) =>
  driveUrl(agent, `/${encodeURIComponent(driveId)}/files/${encodeURIComponent(nodeId)}/content`, { download: download ? 1 : null });

async function fail(response: Response): Promise<never> {
  let code = "error";
  let message = `Request failed (${response.status})`;
  try {
    const body = (await response.json()) as { error?: { code?: string; message?: string } };
    code = body.error?.code ?? code;
    message = body.error?.message ?? message;
  } catch {
    // Not JSON: keep the generic text.
  }
  throw new DriveError(response.status, code, message);
}

export async function request<T>(agent: string, path: string, init: { method?: string; body?: unknown; query?: Record<string, string | number | null | undefined>; signal?: AbortSignal } = {}): Promise<T> {
  const response = await fetch(driveUrl(agent, path, init.query), {
    method: init.method ?? "GET",
    credentials: "same-origin",
    headers: init.body === undefined ? undefined : { "content-type": "application/json" },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: init.signal,
  });
  if (!response.ok) return fail(response);
  return (await response.json()) as T;
}

const id = encodeURIComponent;

export const driveApi = {
  list: (agent: string, signal?: AbortSignal) => request<{ drives: Drive[] }>(agent, "", { signal }).then((r) => r.drives),
  provision: (agent: string, driveId: string) => request<{ drive: Drive }>(agent, `/${id(driveId)}/provision`, { method: "POST" }).then((r) => r.drive),
  nodes: (agent: string, driveId: string, query: { parent?: string | null; q?: string; cursor?: string | null }, signal?: AbortSignal) =>
    request<Listing>(agent, `/${id(driveId)}/nodes`, { query: { ...query, limit: 200 }, signal }),
  newFolder: (agent: string, driveId: string, name: string, parentId: string | null) =>
    request<{ node: DriveNode }>(agent, `/${id(driveId)}/folders`, { method: "POST", body: { name, ...(parentId ? { parentId } : {}) } }).then((r) => r.node),
  grants: (agent: string, driveId: string) => request<Grants>(agent, `/${id(driveId)}/grants`),
  candidates: (agent: string, driveId: string) => request<Candidates>(agent, `/${id(driveId)}/candidates`),
  grant: (agent: string, driveId: string, subjectType: "agent" | "team", subjectId: string, role: GrantRole) =>
    request<{ grant: Grant }>(agent, `/${id(driveId)}/grants`, { method: "PUT", body: { subjectType, subjectId, role } }).then((r) => r.grant),
  revoke: (agent: string, driveId: string, grantId: string) => request<unknown>(agent, `/${id(driveId)}/grants/${id(grantId)}`, { method: "DELETE" }),
  transfer: (agent: string, driveId: string, agentId: string) => request<{ drive: Drive }>(agent, `/${id(driveId)}/transfer`, { method: "POST", body: { agentId } }).then((r) => r.drive),
  createDrive: (agent: string, name: string) => request<{ drive: Drive }>(agent, "", { method: "POST", body: { name } }).then((r) => r.drive),
};

/** Upload one file with progress (fetch cannot report upload progress, XHR can). Rejects with a DriveError. */
export function uploadFile(
  agent: string,
  driveId: string,
  file: File,
  parentId: string | null,
  onProgress: (fraction: number) => void,
  signal?: AbortSignal,
): Promise<DriveNode> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", driveUrl(agent, `/${id(driveId)}/files`, { name: file.name, parent: parentId }));
    xhr.withCredentials = true;
    xhr.setRequestHeader("content-type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (event) => event.lengthComputable && onProgress(event.loaded / event.total);
    xhr.onerror = () => reject(new DriveError(0, "network", "The upload could not reach the server."));
    xhr.onabort = () => reject(new DriveError(0, "aborted", "Upload cancelled."));
    xhr.onload = () => {
      let body: { node?: DriveNode; error?: { code?: string; message?: string } } = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {
        // Keep the status text below.
      }
      if (xhr.status >= 200 && xhr.status < 300 && body.node) resolve(body.node);
      else reject(new DriveError(xhr.status, body.error?.code ?? "error", uploadMessage(xhr.status, body.error?.message)));
    };
    signal?.addEventListener("abort", () => xhr.abort());
    xhr.send(file);
  });
}

export const MAX_UPLOAD = 25 * 1024 * 1024;

function uploadMessage(status: number, message?: string) {
  if (status === 413) return "This file is over the 25 MB limit.";
  if (status === 409) return "A file with this name is already here.";
  if (status === 403) return "You can only view this drive.";
  return message ?? `Upload failed (${status})`;
}

/** Saves a file: the content address with `download=1`, which the server answers as an attachment, so the page stays put. */
export const downloadFile = (agent: string, driveId: string, node: { id: string }) =>
  window.location.assign(contentUrl(agent, driveId, node.id, true));
