import { expect, it } from "vitest";

import { ApiProblemError } from "../api/problem";
import { cleanTeamName } from "./clean-team-name";

it("puts a name on one line, without spaces around it", () => {
  expect(cleanTeamName("  Market \n research ")).toBe("Market research");
  expect(cleanTeamName("x".repeat(60))).toHaveLength(60);
});

it.each(["", "   ", "Bell \u{7}"])("refuses %j", (name) => {
  expect(() => cleanTeamName(name)).toThrow(
    new ApiProblemError(400, "invalid_request", "name: Give the team a name without line breaks"),
  );
});

it("refuses a name of more than 60 characters", () => {
  expect(() => cleanTeamName("x".repeat(64))).toThrow(
    new ApiProblemError(400, "invalid_request", "name: At most 60 characters"),
  );
});
