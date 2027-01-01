/** A fake terminal and a fake API for the CLI tests. */
import { parse } from "yaml";

import type { Io } from "../src/types";

export type Seen = { method: string; path: string; headers: Record<string, string>; body: unknown };
type Answer = { status?: number; body?: unknown; bytes?: Uint8Array };

export function harness(
  opts: {
    env?: Record<string, string>;
    tty?: boolean;
    files?: Record<string, string>;
    answers?: Record<string, Answer>;
    stdin?: string;
    secret?: string | null;
  } = {},
) {
  const files = new Map<string, Uint8Array>(
    Object.entries(opts.files ?? {}).map(([k, v]) => [k, new TextEncoder().encode(v)]),
  );
  const seen: Seen[] = [];
  const out: string[] = [];
  const err: string[] = [];
  const bytes: Uint8Array[] = [];
  const answers = opts.answers ?? {};
  const io: Io = {
    env: opts.env ?? {},
    tty: opts.tty ?? false,
    stdin: async () => opts.stdin ?? "",
    secret: async () => opts.secret ?? null,
    out: (t) => void out.push(t),
    bytes: (b) => void bytes.push(b),
    err: (t) => void err.push(t),
    configDir: "/cfg",
    readFile: async (p) => {
      const f = files.get(p);
      if (!f) throw Object.assign(new Error("No such file"), { code: "ENOENT" });
      return f;
    },
    writeFile: async (p, d) => void files.set(p, d),
    fetch: async (input: string | URL | Request, init?: RequestInit) => {
      const url = new URL(String(input));
      const headers = Object.fromEntries(
        Object.entries((init?.headers ?? {}) as Record<string, string>),
      );
      const entry: Seen = {
        method: init?.method ?? "GET",
        path: url.pathname + url.search,
        headers,
        body:
          init?.body instanceof Uint8Array
            ? [...init.body]
            : init?.body
              ? JSON.parse(String(init.body))
              : undefined,
      };
      seen.push(entry);
      const answer =
        answers[`${entry.method} ${url.pathname}`] ?? answers[`${entry.method} ${entry.path}`];
      if (!answer) {
        return Response.json(
          { error: { code: "not_found", message: "No such route in the stub" } },
          { status: 404 },
        );
      }
      if (answer.bytes) {
        return new Response(answer.bytes as BodyInit, { status: answer.status ?? 200 });
      }
      return Response.json(answer.body ?? {}, { status: answer.status ?? 200 });
    },
  };
  return {
    io,
    answers,
    seen,
    files,
    out: () => out.join(""),
    err: () => err.join(""),
    bytes,
    config: () =>
      files.has("/cfg/config.yaml")
        ? parse(new TextDecoder().decode(files.get("/cfg/config.yaml")))
        : null,
    configText: () => new TextDecoder().decode(files.get("/cfg/config.yaml") ?? new Uint8Array()),
  };
}

export const person = (address: string, name = "") => ({ address, name });
export const agent = {
  id: "ag_1",
  slug: "ada",
  displayName: "Ada",
  title: "Accountant",
  team: "Finance",
  managerId: null,
  status: "active",
  address: "ada.acme@mail.agenticid.cloud",
  createdAt: "2026-12-09T10:00:00.000Z",
  manager: false,
};
export const me = { agent, scopes: ["mail:self"] };
export const summary = {
  id: "msg_1",
  threadId: "th_1",
  direction: "in",
  subject: "Invoice 1042",
  from: person("bob@example.com", "Bob"),
  to: [person(agent.address)],
  cc: [],
  snippet: "Hi",
  at: "2026-12-09T10:30:15.000Z",
  read: false,
  attachmentCount: 1,
};
export const detail = {
  ...summary,
  body: "Please pay.",
  messageId: "<a@x>",
  inReplyTo: "",
  references: "",
  files: [{ id: "att_1", filename: "invoice.pdf", contentType: "application/pdf", sizeBytes: 5 }],
};
