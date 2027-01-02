import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { beforeEach, expect, it, vi } from "vitest";

import { apiNotFound } from "./api-not-found";
import { forbidden } from "./forbidden";
import { notFound } from "./not-found";
import { onApiError } from "./on-api-error";
import { ApiProblemError } from "./problem";

const log = vi.hoisted(() => ({ error: vi.fn<(message: string, fields: object) => void>() }));
vi.mock("void/log", () => ({ logger: log }));

const answer = async (error: Error): Promise<{ status: number; body: unknown }> => {
  const app = new Hono();
  app.get("/", () => {
    throw error;
  });
  app.onError(onApiError);
  const response = await app.request("/");
  return { status: response.status, body: await response.json() };
};

beforeEach(() => {
  log.error.mockClear();
});

it.each([
  [new ApiProblemError(409, "slug_taken", "That address is taken"), 409, "slug_taken"],
  [forbidden(), 403, "forbidden"],
  [notFound(), 404, "not_found"],
])("answers a refusal with its own status and code", async (problem, status, code) => {
  expect(await answer(problem)).toEqual({
    status,
    body: { error: { code, message: problem.message } },
  });
  expect(log.error).not.toHaveBeenCalled();
});

it.each([400, 415] as const)("asks for JSON when the body cannot be read (%d)", async (status) => {
  expect(await answer(new HTTPException(status))).toEqual({
    status,
    body: {
      error: {
        code: "invalid_request",
        message: "Send a JSON body with content-type application/json",
      },
    },
  });
});

it.each([new Error("connection to 10.0.0.1 lost"), new HTTPException(502)])(
  "hides and logs what went wrong inside",
  async (error) => {
    expect(await answer(error)).toEqual({
      status: 500,
      body: { error: { code: "internal", message: "Something went wrong" } },
    });
    expect(log.error).toHaveBeenCalledTimes(1);
  },
);

it("answers an unknown path with 404", async () => {
  const app = new Hono();
  app.notFound(apiNotFound);
  const response = await app.request("/nothing");
  expect(response.status).toBe(404);
  expect(await response.json()).toEqual({ error: { code: "not_found", message: "Not found" } });
});
