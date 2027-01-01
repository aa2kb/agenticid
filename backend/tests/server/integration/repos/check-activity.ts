import { expect } from "vitest";
import { z } from "zod";

import type { World } from "../../../support/teams-world";
import { repoClient } from "./repo-client";
import type { Repository } from "./repo-client";

const { api, share } = repoClient;
const activity = z.object({
  events: z.array(
    z.object({ action: z.string(), subject: z.object({ id: z.string() }).nullable() }),
  ),
});
const profileEvents = z.object({
  events: z.array(z.object({ title: z.string(), type: z.string() })),
});
const counts = z.object({ counts: z.object({ repositories: z.number() }) });

/** Verify the repository shows each viewer their own part of the activity. */
export async function checkActivity({
  our,
  other,
  repo,
}: {
  our: World;
  other: World;
  repo: Repository;
}): Promise<void> {
  const all = activity.parse(
    (await api(our.ann, "GET", `/v1/repos/${repo.id}/activity?limit=100`)).data,
  ).events;
  expect(all.map((event) => event.action)).toEqual(
    expect.arrayContaining([
      "repo.created",
      "repo.shared",
      "repo.access_changed",
      "repo.access_removed",
      "repo.token_created",
      "repo.token_revoked",
      "repo.token_disabled",
    ]),
  );
  await share(our.ann, repo.id, { subjectType: "agent", subjectId: our.boss.id, role: "read" });
  const boss = activity.parse(
    (await api(our.boss, "GET", `/v1/repos/${repo.id}/activity?limit=100`)).data,
  ).events;
  expect(
    boss.filter(
      (event) =>
        event.action !== "repo.created" &&
        event.subject?.id !== our.boss.id &&
        event.subject?.id !== our.allAgents,
    ),
  ).toEqual([]);

  const own = profileEvents.parse(
    (await api(our.ann, "GET", `/v1/agents/${our.ann.id}/activity?type=repo&limit=100`)).data,
  ).events;
  expect(own.map((event) => event.title)).toContain("Created repository: warehouse-sync");
  const outsider = (await api(other.ann, "GET", `/v1/agents/${our.ann.id}/activity?type=repo`))
    .status;
  expect(outsider).toBe(404);
  const stranger = our.cy; // lost every direct grant, but All Agents can read
  expect((await api(stranger, "GET", `/v1/agents/${our.ann.id}/activity?type=repo`)).ok).toBe(true);
  const profile = (await api(our.ann, "GET", `/v1/agents/${our.ann.id}/profile`)).data;
  expect(counts.parse(profile).counts.repositories).toBeGreaterThan(0);
}
