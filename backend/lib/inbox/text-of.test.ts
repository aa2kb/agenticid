import { expect, it, vi } from "vitest";
import { storage } from "void/storage";

import { textOf } from "./text-of";

vi.mock("void/storage", async () =>
  (await import("../../tests/support/storage")).voidStorageMock(),
);

const row = (rawKey: string): { direction: "out"; rawKey: string } => ({
  direction: "out",
  rawKey,
});
const store = async (key: string, text: string): Promise<void> => {
  await storage.put(key, new TextEncoder().encode(text));
};

it("reads the text of a sent message, or the words of its HTML", async () => {
  await store("text", JSON.stringify({ text: "Hello", html: null }));
  await store("html", JSON.stringify({ text: "", html: "<p>Hi <b>there</b></p>" }));
  expect(await textOf(row("text"))).toBe("Hello");
  expect(await textOf(row("html"))).toBe("Hi there");
});

it("is empty when the message is missing", async () => {
  expect(await textOf(row("missing"))).toBe("");
  expect(await textOf({ direction: "in", rawKey: "missing" })).toBe("");
});

it.each(["not json", "[]", '{"text":5}'])(
  "is empty for the unreadable record %s",
  async (record) => {
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    await store("bad", record);
    expect(await textOf(row("bad"))).toBe("");
    expect(log).toHaveBeenCalledTimes(1);
    log.mockRestore();
  },
);
