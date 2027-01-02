import { expect, it, vi } from "vitest";

import { loadClerk } from "./load-clerk";
import { resendCode } from "./resend-code";

vi.mock("./load-clerk", () => ({ loadClerk: vi.fn() }));

it("sends the code again for the sign-in or the sign-up", async () => {
  const signIn = {
    supportedFirstFactors: [{ strategy: "email_code", emailAddressId: "em_1" }],
    prepareFirstFactor: vi.fn(),
  };
  const signUp = { prepareEmailAddressVerification: vi.fn() };
  vi.mocked(loadClerk).mockResolvedValue({ client: { signIn, signUp } } as never);
  await resendCode("sign-up");
  expect(signUp.prepareEmailAddressVerification).toHaveBeenCalledWith({ strategy: "email_code" });
  expect(signIn.prepareFirstFactor).not.toHaveBeenCalled();
  await resendCode("sign-in");
  expect(signIn.prepareFirstFactor).toHaveBeenCalledWith({
    strategy: "email_code",
    emailAddressId: "em_1",
  });
});

it("does nothing for a sign-in that cannot get a code", async () => {
  const signIn = { supportedFirstFactors: null, prepareFirstFactor: vi.fn() };
  vi.mocked(loadClerk).mockResolvedValue({ client: { signIn } } as never);
  await resendCode("sign-in");
  expect(signIn.prepareFirstFactor).not.toHaveBeenCalled();
});
