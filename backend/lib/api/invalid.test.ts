import { OpenAPIHono, createRoute, z } from "@hono/zod-openapi";
import { expect, it } from "vitest";

import { invalidRequest } from "./invalid";
import type { ApiEnv } from "./route";

const app = new OpenAPIHono<ApiEnv>({ defaultHook: invalidRequest });
const input = z.strictObject({ owner: z.object({ name: z.string("A name is needed") }) });
app.openapi(
  createRoute({
    method: "post",
    path: "/",
    request: { body: { required: true, content: { "application/json": { schema: input } } } },
    responses: { 200: { description: "Saved" } },
  }),
  (c) => c.text("saved"),
);

const postInput = async (value: unknown): Promise<Response> =>
  app.request("/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(value),
  });

it("lets a valid request through", async () => {
  expect(await (await postInput({ owner: { name: "Ada" } })).text()).toBe("saved");
});

it("refuses an invalid one and names the field at fault", async () => {
  const response = await postInput({ owner: {} });
  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({
    error: { code: "invalid_request", message: "owner.name: A name is needed" },
  });
});
