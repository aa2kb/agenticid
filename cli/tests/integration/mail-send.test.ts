import { expect, it } from "vitest";

import { createTerminal } from "../support/create-terminal";
import { signedIn } from "../support/sample-agent";
import { mailAnswers } from "../support/sample-mail";

const setup = { env: signedIn, answers: mailAnswers };

it("send builds the message from flags, a file and standard input", async () => {
  const files = {
    "/tmp/body.txt": "From a file",
    "/tmp/report.csv": "a,b",
    "/tmp/page.html": "<p>hi</p>",
  };
  const terminal = createTerminal({ ...setup, files });
  const recipients = "--to a@example.com,b@example.com --cc c@example.com";
  const bodies = "--text-file /tmp/body.txt --html-file /tmp/page.html";
  const line = `mail send ${recipients} --subject Hello ${bodies} --attach /tmp/report.csv`;
  expect(await terminal.run(line)).toBe(0);
  const content = Buffer.from("a,b").toString("base64");
  expect(terminal.seen[0]?.body).toEqual({
    to: ["a@example.com", "b@example.com"],
    cc: ["c@example.com"],
    bcc: [],
    subject: "Hello",
    text: "From a file",
    html: "<p>hi</p>",
    attachments: [{ filename: "report.csv", contentType: "text/csv", content }],
  });
  expect(terminal.json()).toHaveProperty("message.id", "msg_1");
  const piped = createTerminal({ ...setup, stdin: "From stdin" });
  await piped.run("mail send --to a@example.com --subject Hi --text -");
  expect(piped.seen[0]?.body).toHaveProperty("text", "From stdin");
});

it("send needs recipients, a subject and a body, and not two bodies", async () => {
  for (const flags of [
    "--subject S --text t",
    "--to a@example.com --text t",
    "--to a@example.com --subject S",
    "--to a@example.com --subject S --text t --text-file x",
    "--to a@example.com --subject S --text-file /nope",
  ]) {
    const terminal = createTerminal(setup);
    expect(await terminal.run(`mail send ${flags}`), flags).toBe(1);
    expect(terminal.seen).toHaveLength(0);
  }
});
