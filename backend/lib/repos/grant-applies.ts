import { repoGrants } from "@schema";
import { and, eq, inArray, or } from "void/db";
import type { SQL } from "void/db";

import { allAgentsId } from "@/lib/teams/rules";
import { activeTeamIds } from "@/server/teams/active-team-ids";

import type { Who } from "./model";

const teamApplies = (who: Who): SQL | undefined =>
  and(
    eq(repoGrants.subjectType, "team"),
    or(
      inArray(repoGrants.subjectId, activeTeamIds(who.workspaceId, who.id)),
      eq(repoGrants.subjectId, allAgentsId(who.workspaceId)),
    ),
  );

/** The grants that apply to this caller. Team grants reach agents only: people are not members of agent teams. */
export const grantApplies = (who: Who): SQL | undefined =>
  who.type === "user"
    ? and(eq(repoGrants.subjectType, "user"), eq(repoGrants.subjectId, who.id))
    : or(
        and(eq(repoGrants.subjectType, "agent"), eq(repoGrants.subjectId, who.id)),
        teamApplies(who),
      );
