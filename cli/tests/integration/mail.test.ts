import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";
import { mailAnswers } from "../support/sample-mail";

const setup = { env: signedIn, answers: mailAnswers };

it("list sends the filters and prints JSON when piped, a table on a terminal", async () => {
  const piped = createTerminal(setup);
  expect(await piped.run("mail list --unread --direction in --limit 5 --q inv")).toBe(0);
  expect(piped.seen[0]?.path).toBe("/v1/me/messages?direction=in&unread=true&q=inv&limit=5");
  expect(piped.json()).toHaveProperty("messages[0].id", "msg_1");
  const tty = createTerminal({ ...setup, tty: true });
  await tty.run("mail list");
  expect(tty.out()).toContain("Invoice 1042");
  expect(tty.out()).toContain("NEW");
  expect(tty.out()).toContain("--cursor cur_2");
  const forced = createTerminal({ ...setup, tty: true });
  await forced.run("mail list --json");
  expect(forced.json()).toHaveProperty("next", "cur_2");
});

it("read, threads, thread and mark call the right routes", async () => {
  const terminal = createTerminal({ ...setup, tty: true });
  await terminal.run("mail read msg_1");
  expect(terminal.out()).toContain("Please pay.");
  expect(terminal.out()).toContain("invoice.pdf (att_1");
  await terminal.run("mail threads");
  await terminal.run("mail thread th_1");
  await terminal.run("mail mark msg_1 --unread");
  await terminal.run("mail mark msg_1");
  expect(terminal.seen.map(({ method, path }) => `${method} ${path}`)).toEqual([
    "GET /v1/me/messages/msg_1",
    "GET /v1/me/threads",
    "GET /v1/me/threads/th_1",
    "PATCH /v1/me/messages/msg_1",
    "PATCH /v1/me/messages/msg_1",
  ]);
  expect(terminal.seen[3]?.body).toEqual({ read: false });
  expect(terminal.seen[4]?.body).toEqual({ read: true });
});

it("reply posts to the message, with reply-all, and names recipients that were refused", async () => {
  const terminal = createTerminal({ ...setup, tty: true });
  expect(await terminal.run("mail reply msg_1 --text Done --all")).toBe(0);
  expect(terminal.seen[0]).toMatchObject({
    method: "POST",
    path: "/v1/me/messages/msg_1/reply",
    body: { text: "Done", replyAll: true },
  });
  expect(terminal.out()).toContain("Not accepted: x@example.com (bounced)");
});

it("attachment writes the bytes to a file or to standard output", async () => {
  const terminal = createTerminal(setup);
  expect(await terminal.run("mail attachment msg_1 att_1 --out /tmp/in.pdf")).toBe(0);
  expect([...(terminal.files.get("/tmp/in.pdf") ?? [])]).toEqual([1, 2, 3, 4, 5]);
  expect(terminal.json()).toEqual({ path: "/tmp/in.pdf", sizeBytes: 5 });
  await terminal.run("mail attachment msg_1 att_1");
  expect([...(terminal.bytes[0] ?? [])]).toEqual([1, 2, 3, 4, 5]);
});

it("ids are escaped in the path", async () => {
  const terminal = createTerminal(setup);
  await terminal.run("mail read ../x");
  expect(terminal.seen[0]?.path).toBe("/v1/me/messages/..%2Fx");
});
