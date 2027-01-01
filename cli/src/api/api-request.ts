/** One request to the API, before the server address, the key and the standard headers are added. */
export type ApiRequest = {
  method: string;
  /** From the slash on, with its query. */
  path: string;
  /** Sent as JSON. */
  body?: unknown;
  /** A file to send as the body. */
  bytes?: Uint8Array | undefined;
  /** More headers, such as the `range` of a file. */
  headers?: Readonly<Record<string, string>> | undefined;
  /** Another key than the one in use. Null sends none: a guest's private link is its own permission. */
  key?: string | null | undefined;
  /** What the answer may be (default: JSON). */
  accept?: string;
};
