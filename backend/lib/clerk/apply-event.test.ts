import { beforeEach, expect, it, vi } from "vitest";

import { applyEvent } from "./apply-event";
import type { ClerkEvent } from "./change-for-event";

const directory = vi.hoisted(() => ({
  directoryWrite: vi.fn(async (write: (tx: unknown) => Promise<unknown>) => write({})),
  findUser: vi.fn(),
  markSync: vi.fn(),
}));
const currentProfile = vi.hoisted(() => vi.fn());
vi.mock("../directory/directory-write", () => directory);
vi.mock("../directory/find-user", () => directory);
vi.mock("../directory/mark-sync", () => directory);
vi.mock("./current-profile", () => ({ currentProfile }));

const eventOf = (type: string, id?: string): ClerkEvent =>
  ({ type, data: { id }, timestamp: 1000, instance_id: "ins_one" }) as ClerkEvent;

beforeEach(() => {
  vi.clearAllMocks();
  currentProfile.mockResolvedValue(null);
});

it("refuses an event without an identity", async () => {
  await expect(applyEvent(eventOf("user.created"))).rejects.toThrow("Missing identity");
  expect(directory.directoryWrite).not.toHaveBeenCalled();
});

it("records a delivery for a person Clerk does not know", async () => {
  await expect(applyEvent(eventOf("user.created", "user_ada"))).resolves.toBe("absent");
  expect(directory.markSync).toHaveBeenCalledExactlyOnceWith({}, "ins_one", "receivedAt");
});

it("asks for the event again when that person appeared in the meantime", async () => {
  directory.findUser.mockResolvedValueOnce(null).mockResolvedValueOnce({ id: "us_ada" });
  await expect(applyEvent(eventOf("user.created", "user_ada"))).rejects.toThrow(
    "Retry concurrent identity change",
  );
});

it("writes nothing for an event the directory does not follow", async () => {
  await expect(applyEvent(eventOf("session.created", "sess_one"))).resolves.toBe("ignored");
  expect(directory.markSync).not.toHaveBeenCalled();
});

it("does not ask again for an event it does not follow, even without an identity", async () => {
  await expect(applyEvent(eventOf("user.merged"))).resolves.toBe("ignored");
  expect(directory.markSync).not.toHaveBeenCalled();
});
