import { expect, it, vi } from "vitest";

import { loadClerk } from "./load-clerk";
import { saveName } from "./save-name";

vi.mock("./load-clerk", () => ({ loadClerk: vi.fn() }));

const setActive = vi.fn();
const names = { firstName: "Jane", lastName: "Doe" };

function signUpAnswers(answer: { status: string; createdSessionId: string | null }): void {
  const client = { signUp: { update: vi.fn(async () => answer) } };
  vi.mocked(loadClerk).mockResolvedValue({ user: null, client, setActive } as never);
}

it("renames a signed-in user with the trimmed names", async () => {
  const update = vi.fn();
  vi.mocked(loadClerk).mockResolvedValue({ user: { update } } as never);
  await saveName(" Jane ", " Doe ");
  expect(update).toHaveBeenCalledWith(names);
});

it("finishes a sign-up and signs in", async () => {
  signUpAnswers({ status: "complete", createdSessionId: "se_1" });
  await saveName("Jane", "Doe");
  expect(setActive).toHaveBeenCalledWith({ session: "se_1" });
});

it("refuses a sign-up that did not finish", async () => {
  signUpAnswers({ status: "missing_requirements", createdSessionId: null });
  await expect(saveName("Jane", "Doe")).rejects.toThrow("Sign-up did not finish. Try again.");
  signUpAnswers({ status: "complete", createdSessionId: null });
  await expect(saveName("Jane", "Doe")).rejects.toThrow("Sign-in did not finish. Try again.");
});
