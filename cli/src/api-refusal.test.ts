import { expect, it } from "vitest";

import { apiRefusal } from "./api-refusal";
import type { CliError } from "./types";

const answer = async (body: string, init: ResponseInit): Promise<CliError> =>
  apiRefusal(new Response(body, init));

it("keeps the API's own words", async () => {
  const body = JSON.stringify({ error: { code: "name_taken", message: "That name is taken" } });
  await expect(answer(body, { status: 409 })).resolves.toMatchObject({
    code: "name_taken",
    message: "That name is taken",
    exit: 3,
    cooldown: undefined,
  });
});

it.each(["<html>", "null", "[]", "", '{"error":{"code":7}}'])(
  "names the status for %s",
  async (body) => {
    await expect(answer(body, { status: 502 })).resolves.toMatchObject({
      code: "http_502",
      message: "The API answered 502",
    });
  },
);

it("says when the next try is allowed and when to sign in", async () => {
  const times = { nextAllowedAt: "2026-12-09T10:05:00Z", serverTime: "2026-12-09T10:00:00Z" };
  const headers = { "retry-after": "300" };
  const limited = await answer(JSON.stringify(times), { status: 429, headers });
  expect(limited.cooldown).toEqual({ ...times, retryAfter: 300 });
  await expect(answer("", { status: 401 })).resolves.toMatchObject({ exit: 2 });
});
