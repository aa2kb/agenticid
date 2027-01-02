import { expect, it, vi } from "vitest";

import { readBoundedBody } from "./read-bounded-body";

const url = "https://app.example.test/hook";
const postOf = (body: BodyInit | null, headers: Record<string, string> = {}): Request =>
  new Request(url, { method: "POST", body, headers });

it("keeps the body and the headers", async () => {
  const copy = await readBoundedBody(postOf("héllo", { "svix-id": "msg_1" }), 6);
  expect(await copy?.text()).toBe("héllo");
  expect(copy?.headers.get("svix-id")).toBe("msg_1");
});

it("refuses a request without a body, or one that says it is too large", async () => {
  await expect(readBoundedBody(postOf(null), 6)).resolves.toBeNull();
  await expect(readBoundedBody(postOf("a", { "content-length": "7" }), 6)).resolves.toBeNull();
});

it("stops reading a body that turns out too large", async () => {
  const cancel = vi.fn();
  const pull = (controller: ReadableStreamDefaultController<Uint8Array>): void => {
    controller.enqueue(new Uint8Array(4));
  };
  const body = new ReadableStream({ pull, cancel });
  const request = new Request(url, { method: "POST", body, duplex: "half" } as RequestInit);
  await expect(readBoundedBody(request, 6)).resolves.toBeNull();
  expect(cancel).toHaveBeenCalledTimes(1);
});

it("refuses a body that is not text", async () => {
  await expect(readBoundedBody(postOf(new Uint8Array([255])), 6)).rejects.toThrow(TypeError);
});
