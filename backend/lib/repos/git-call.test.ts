import { expect, it } from "vitest";

import { gitCall } from "./git-call";

const remote = "https://agenticid.test/git/rp_1/notes.git";
const authorization = `Basic ${btoa("git:a-secret")}`;

const ask = (path: string, init: RequestInit = {}): ReturnType<typeof gitCall> =>
  gitCall(new Request(`${remote}${path}`, { headers: { authorization }, ...init }));

const statusOf = (answer: ReturnType<typeof gitCall>): number | null =>
  answer instanceof Response ? answer.status : null;

it("reads the repository, the service and the token", () => {
  expect(ask("/info/refs?service=git-upload-pack")).toEqual({
    repoId: "rp_1",
    endpoint: "info/refs",
    service: "git-upload-pack",
    secret: "a-secret",
  });
  expect(ask("/git-receive-pack", { method: "POST" })).toMatchObject({
    endpoint: "git-receive-pack",
    service: "git-receive-pack",
  });
});

it("refuses what Git's smart HTTP protocol does not have", () => {
  expect(statusOf(ask("/HEAD"))).toBe(404);
  expect(statusOf(ask("/info/refs"))).toBe(403);
  expect(statusOf(ask("/git-upload-pack"))).toBe(405);
});

it("asks for a token when there is none", () => {
  const answer = ask("/info/refs?service=git-upload-pack", { headers: {} });
  expect(answer).toBeInstanceOf(Response);
  expect(statusOf(answer)).toBe(401);
});
