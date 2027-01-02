import { expect, it, vi } from "vitest";
import { storage } from "void/storage";

import { downloadResponse } from "./download-response";

vi.mock("void/storage", async () =>
  (await import("../../tests/support/storage")).voidStorageMock(),
);

const KEY = "ws/one/mail/file";

it("serves a file of any type as an opaque attachment", async () => {
  await storage.put(KEY, new TextEncoder().encode("<script>alert(1)</script>"));
  const response = await downloadResponse(KEY, "page.html");
  expect(await response?.text()).toBe("<script>alert(1)</script>");
  expect(Object.fromEntries(response?.headers ?? [])).toEqual({
    "content-type": "application/octet-stream",
    "content-disposition": `attachment; filename="page.html"; filename*=UTF-8''page.html`,
    "x-content-type-options": "nosniff",
    "cache-control": "private, no-store",
    "content-security-policy": "default-src 'none'; sandbox",
  });
});

it("never lets a file name write a header of its own", async () => {
  await storage.put(KEY, new Uint8Array([1]));
  const response = await downloadResponse(KEY, 'a"; x=\r\nSet-Cookie: b=ü');
  expect(response?.headers.get("set-cookie")).toBeNull();
  expect(response?.headers.get("content-disposition")).toBe(
    `attachment; filename="a__ x___Set-Cookie_ b__"; filename*=UTF-8''a%22%3B%20x%3D%0D%0ASet-Cookie%3A%20b%3D%C3%BC`,
  );
});

it("names a file without a name, and answers null for one that is not stored", async () => {
  await storage.put(KEY, new Uint8Array([1]));
  const response = await downloadResponse(KEY, "");
  expect(response?.headers.get("content-disposition")).toBe(
    `attachment; filename="download"; filename*=UTF-8''download`,
  );
  expect(await downloadResponse("ws/one/mail/other", "a.txt")).toBeNull();
});
