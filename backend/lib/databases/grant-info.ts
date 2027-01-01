import type { databaseGrants } from "@schema";

import type { Role } from "./access";

export type GrantRow = typeof databaseGrants.$inferSelect;
export type SubjectType = GrantRow["subjectType"];
/** Who a grant is for: an agent, a team, a person or the whole workspace. */
export type GrantSubject = {
  type: SubjectType;
  id: string;
  name: string;
  kind?: "custom" | "all_agents";
  archived?: boolean;
  email?: string;
};
export type GrantInfo = {
  id: string;
  subject: GrantSubject;
  role: Role;
  createdAt: number;
  updatedAt: number;
};
export type GrantInput = { subjectType: SubjectType; subjectId: string; role: Role };
/** What a call about one grant works on. */
export type GrantTarget = { databaseId: string; grant: string };
