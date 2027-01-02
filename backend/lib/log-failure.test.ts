import { expect, it, vi } from "vitest";

import { logFailure } from "./log-failure";

it("logs what failed without the error's own words and answers null", async () => {
  const warn = vi.spyOn(console, "warn").mockReturnValue();
  const error = vi.spyOn(console, "error").mockReturnValue();
  const refused = Promise.reject(new TypeError("mia@acme.test is taken"));
  await expect(refused.catch(logFailure("Will retry"))).resolves.toBeNull();
  expect(warn).toHaveBeenCalledWith('{"msg":"Will retry","error":"TypeError"}');
  expect(logFailure("Gave up", "error")(new RangeError("secret"))).toBeNull();
  const line = String(error.mock.calls[0]?.[0]);
  expect(line).toContain('"msg":"Gave up","error":"RangeError","at":["at ');
  expect(line).toContain("log-failure.test.ts");
  expect(line).not.toContain("secret");
});
