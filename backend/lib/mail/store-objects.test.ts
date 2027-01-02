import { beforeEach, expect, it, vi } from "vitest";
import { storage } from "void/storage";

import { storedKeys } from "../../tests/support/stored-files";
import { storeObjects } from "./store-objects";

vi.mock("void/storage", async () =>
  (await import("../../tests/support/storage")).voidStorageMock(),
);

const objects = ["one", "two"].map((key) => ({
  key,
  content: new Uint8Array([1]),
  contentType: "text/plain",
}));
const down = async (): Promise<never> => {
  throw new Error("Database down");
};

beforeEach(async () => {
  await storage.delete(await storedKeys());
});

it("writes the objects before the rows that refer to them", async () => {
  const atCommit: string[][] = [];
  await storeObjects(objects, { commit: async () => void atCommit.push(await storedKeys()) });
  expect(atCommit).toEqual([["one", "two"]]);
});

it("removes what it wrote when an object cannot be stored, and writes no rows", async () => {
  const commit = vi.fn();
  const spy = vi
    .spyOn(storage, "put")
    .mockImplementationOnce(storage.put.bind(storage))
    .mockRejectedValueOnce(new Error("storage unavailable"));
  await expect(storeObjects(objects, { commit })).rejects.toThrow("storage unavailable");
  spy.mockRestore();
  expect(commit).not.toHaveBeenCalled();
  expect(await storedKeys()).toEqual([]);
});

it("removes the objects when the rows cannot be written", async () => {
  await expect(storeObjects(objects, { commit: down })).rejects.toThrow("Database down");
  expect(await storedKeys()).toEqual([]);
});

it("answers with the caller's own error once the objects are removed", async () => {
  const onRemoved = (): never => {
    throw new Error("Do not send it again");
  };
  await expect(storeObjects(objects, { commit: down, onRemoved })).rejects.toThrow(
    "Do not send it again",
  );
  expect(await storedKeys()).toEqual([]);
});

it("keeps the objects of a commit that was saved after all", async () => {
  await storeObjects(objects, { commit: down, isCommitted: async () => true });
  expect(await storedKeys()).toEqual(["one", "two"]);
});

it("leaves the objects alone when it cannot tell whether the commit was saved", async () => {
  const isCommitted = async (): Promise<never> => {
    throw new Error("No answer");
  };
  await expect(storeObjects(objects, { commit: down, isCommitted })).rejects.toThrow("No answer");
  expect(await storedKeys()).toEqual(["one", "two"]);
});

it("answers with the caller's own error also when the objects cannot be removed", async () => {
  const log = vi.spyOn(console, "error").mockReturnValue();
  const spy = vi.spyOn(storage, "delete").mockRejectedValueOnce(new Error("private detail"));
  const onRemoved = (): never => {
    throw new Error("Do not send it again");
  };
  await expect(storeObjects(objects, { commit: down, onRemoved })).rejects.toThrow(
    "Do not send it again",
  );
  spy.mockRestore();
  expect(log).toHaveBeenCalledWith(
    expect.stringContaining('{"msg":"mail objects could not be removed","error":"Error"'),
  );
});
