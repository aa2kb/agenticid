import { expect, it, vi } from "vitest";

import { jsonBody } from "./json-body";

it("reads a JSON body and answers null for anything else", async () => {
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  await expect(jsonBody(new Response('{"a":1}'))).resolves.toEqual({ a: 1 });
  await expect(jsonBody(new Response("oops"))).resolves.toBeNull();
  await expect(jsonBody(new Response(null))).resolves.toBeNull();
  expect(warn).not.toHaveBeenCalled();
  const used = new Response("{}");
  await used.text();
  await expect(jsonBody(used)).resolves.toBeNull();
  expect(warn).toHaveBeenCalledWith('{"msg":"A JSON body could not be read","error":"TypeError"}');
});
