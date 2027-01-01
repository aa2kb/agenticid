import { searchPdfs } from "@schema";
import { and, eq, ne } from "void/db";

import { db } from "@/server/database";

import type { WaitingPdf } from "./next-pdf";

/** Reserve before parsing: the number of this attempt, or null when another run took the file first. */
export async function claimPdf({ file, prior }: WaitingPdf, now: Date): Promise<number | null> {
  const attempts = (prior?.attempts ?? 0) + 1;
  const state = { status: "working" as const, attempts, updatedAt: now };
  const claimed = prior
    ? await db
        .update(searchPdfs)
        .set(state)
        .where(
          and(
            eq(searchPdfs.nodeId, file.id),
            eq(searchPdfs.attempts, prior.attempts),
            ne(searchPdfs.status, "ready"),
          ),
        )
        .returning()
    : await db
        .insert(searchPdfs)
        .values({
          nodeId: file.id,
          workspaceId: file.workspaceId,
          driveId: file.driveId,
          ranges: [],
          ...state,
        })
        .onConflictDoNothing()
        .returning();
  return claimed.length > 0 ? attempts : null;
}
