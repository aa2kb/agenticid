import { apiRefusal } from "../api-refusal";
import { isTimeout } from "../is-timeout";
import { notSignedIn } from "../sign-in/not-signed-in";
import { CliError, EXIT } from "../types";
import type { Io } from "../types";
import type { ApiRequest } from "./api-request";

const TIMEOUT_MS = 30_000;

/** Where requests go and who sends them. */
export type Connection = {
  io: Io;
  apiUrl: string;
  /** The key in use, if there is one. */
  key: string | null;
  version: string;
  /** Whose data to read, for a read on behalf of another agent. */
  target: string | undefined;
};

function readKey(connection: Connection, request: ApiRequest): string | null {
  if (request.key === null) return null;
  const key = request.key ?? connection.key;
  if (key !== null && key !== "") return key;
  throw notSignedIn();
}

function writeUrl({ apiUrl, target }: Connection, { method, path }: ApiRequest): string {
  const reads = method === "GET" && !path.startsWith("/v1/agents");
  if (target === undefined || !reads) return `${apiUrl}${path}`;
  return `${apiUrl}${path}${path.includes("?") ? "&" : "?"}agent=${encodeURIComponent(target)}`;
}

function writeHeaders(
  { version }: Connection,
  request: ApiRequest,
  key: string | null,
): Record<string, string> {
  const { body, bytes, headers, accept = "application/json" } = request;
  return {
    ...(key === null ? {} : { authorization: `Bearer ${key}` }),
    "user-agent": `agenticid-cli/${version}`,
    accept,
    ...(body === undefined ? {} : { "content-type": "application/json" }),
    ...(bytes === undefined ? {} : { "content-type": "application/octet-stream" }),
    ...headers,
  };
}

function writeBody({ body, bytes }: ApiRequest): Pick<RequestInit, "body"> {
  if (bytes !== undefined) return { body: new Uint8Array(bytes) };
  return body === undefined ? {} : { body: JSON.stringify(body) };
}

/** Sends one request and returns the answer. Anything but a success becomes the error the CLI prints. */
export async function sendRequest(connection: Connection, request: ApiRequest): Promise<Response> {
  const { io, apiUrl } = connection;
  const headers = writeHeaders(connection, request, readKey(connection, request));
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  const init = { method: request.method, headers, ...writeBody(request), signal };
  const response = await io.fetch(writeUrl(connection, request), init).catch((error: unknown) => {
    const message = isTimeout(error)
      ? `No answer from ${apiUrl} within 30 seconds`
      : `Cannot reach ${apiUrl}`;
    throw new CliError("network", message, { exit: EXIT.network });
  });
  if (!response.ok) throw await apiRefusal(response);
  return response;
}
