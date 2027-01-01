import "./setup";
import { expect, it } from "vitest";

import { runLifecycle } from "./run-lifecycle";
import { viaApi } from "./via-api";
import { viaCli } from "./via-cli";

it("gives the same result through the API and the CLI, from creating a team to restoring it", async () => {
  const apiSteps = await runLifecycle(viaApi);
  const cliSteps = await runLifecycle(viaCli);
  expect(cliSteps).toEqual(apiSteps);
  // Read the expected outcomes once, as a record of the rules.
  expect(Object.fromEntries(apiSteps)).toMatchObject({
    "admin owns its own": "ok",
    "admin names a stranger": "invalid_agent",
    "agent names another owner": "forbidden",
    "admin with owner": "ok",
    "duplicate name": "name_taken",
    "invite bob again": "ok",
    "invite the owner": "already_member",
    "outsider invites": "not_found",
    "bob accepts twice": "ok",
    "dee accepts a declined one": "invitation_closed",
    "cy accepts a revoked one": "invitation_revoked",
    "role owner is invalid": "invalid_role",
    "manager appoints a manager": "forbidden",
    "manager transfers": "forbidden",
    "manager archives": "forbidden",
    "manager edits details": "ok",
    "member edits details": "forbidden",
    "owner leaves": "owner_cannot_leave",
    "former owner archives": "forbidden",
    "archive twice": "ok",
    "invite while archived": "team_archived",
    "edit while archived": "team_archived",
    "restore by member": "not_found",
  });
});
