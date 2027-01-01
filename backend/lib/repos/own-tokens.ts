import { repoTokens } from "@schema";
import { and, eq } from "void/db";
import type { SQL } from "void/db";

import type { Who } from "./model";

/** The caller's own tokens for one repository. */
export const ownTokens = (who: Who, repoId: string): SQL | undefined =>
  and(
    eq(repoTokens.workspaceId, who.workspaceId),
    eq(repoTokens.repoId, repoId),
    eq(repoTokens.ownerType, who.type),
    eq(repoTokens.ownerId, who.id),
  );
