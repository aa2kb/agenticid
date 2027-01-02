import { clerkMemberships, clerkOrganizations } from "@schema";
import { and, isNull } from "void/db";

/** An open membership of an organization that still exists; the query joins both tables. */
export const liveMember = and(
  isNull(clerkMemberships.deletedAt),
  isNull(clerkOrganizations.deletedAt),
);
