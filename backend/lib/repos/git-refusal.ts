type Refused = { status: number; message: string; headers?: Record<string, string> };

/** An answer in plain text: Git shows it to the person at the terminal. */
function refuse({ status, message, headers }: Refused): Response {
  return new Response(`AgenticID: ${message}\n`, {
    status,
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "no-store",
      ...headers,
    },
  });
}

/** Every way a Git request is turned away. */
export const gitRefusal = {
  because: refuse,
  /** For a missing, unknown, expired or revoked token alike. */
  unauthorized: (): Response =>
    refuse({
      status: 401,
      message: "send a valid Git token for this repository as the password",
      headers: { "www-authenticate": 'Basic realm="AgenticID Git"' },
    }),
  /** For what does not exist and what the caller may not see alike. */
  notFound: (): Response => refuse({ status: 404, message: "repository not found" }),
} as const;
