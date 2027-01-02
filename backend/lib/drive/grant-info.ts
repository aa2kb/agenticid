import type { driveGrants } from "@schema";

export type GrantRow = typeof driveGrants.$inferSelect;
export type SubjectType = GrantRow["subjectType"];

/** Who gets access and which role they get. */
export type GrantInput = Pick<GrantRow, "subjectType" | "subjectId" | "role">;

/** One grant of a drive. */
export type GrantTarget = { driveId: string; grantId: string };

/** A grant as the API shows it. */
export type GrantInfo = {
  id: string;
  subject: {
    type: SubjectType;
    id: string;
    name: string;
    /** For a team only. */
    kind?: "custom" | "all_agents";
    archived?: boolean;
  };
  role: GrantRow["role"];
  createdAt: number;
};
