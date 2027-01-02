/** What the stub API answers on one route: JSON by default, or raw bytes. */
export type Answer = { status?: number; body?: unknown; bytes?: Uint8Array<ArrayBuffer> };

/** The answers by route: `GET /v1/me`, or with its query for one exact request. */
export type Answers = Record<string, Answer>;

/** One request the CLI sent. Header names are lowercase; a file's bytes are a list of numbers. */
export type Seen = {
  method: string;
  path: string;
  headers: Readonly<Record<string, string>>;
  body: unknown;
};

type FakeApi = { seen: Seen[]; fetch: typeof fetch };

const NO_ROUTE: Answer = {
  status: 404,
  body: { error: { code: "not_found", message: "No such route in the stub" } },
};

function readBody(body: RequestInit["body"]): unknown {
  if (body instanceof Uint8Array) return [...body.values()];
  if (typeof body === "string" && body !== "") return JSON.parse(body);
  if (body === undefined || body === null || body === "") return undefined;
  throw new Error("The stub API reads only bytes and text");
}

function toResponse({ status = 200, body = {}, bytes }: Answer): Response {
  return bytes ? new Response(bytes, { status }) : Response.json(body, { status });
}

/** A stub API that answers from a list and keeps every request it got. */
export function createFakeApi(answers: Answers): FakeApi {
  const seen: Seen[] = [];
  return {
    seen,
    fetch: async (input, init = {}) => {
      const url = new URL(input instanceof Request ? input.url : input);
      const method = init.method ?? "GET";
      const path = url.pathname + url.search;
      const headers = Object.fromEntries(new Headers(init.headers));
      seen.push({ method, path, headers, body: readBody(init.body) });
      const answer = answers[`${method} ${url.pathname}`] ?? answers[`${method} ${path}`];
      return toResponse(answer ?? NO_ROUTE);
    },
  };
}
