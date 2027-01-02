import { expect, it } from "vitest";

import { ApiProblemError } from "../../api/problem";
import { assignableRole } from "./assignable-role";

it("accepts the two roles an owner may give", () => {
  expect(assignableRole("manager")).toBe("manager");
  expect(assignableRole("member")).toBe("member");
});

it("moves ownership only by transfer", () => {
  expect(() => assignableRole("owner")).toThrow(
    new ApiProblemError(
      400,
      "invalid_role",
      "Ownership moves only by transfer. Roles you can give: manager, member",
    ),
  );
});

it("names the roles when it is asked for an unknown one", () => {
  expect(() => assignableRole("king")).toThrow(
    new ApiProblemError(
      400,
      "invalid_role",
      "Unknown role. Roles: owner, manager, member (owner only by transfer)",
    ),
  );
});
