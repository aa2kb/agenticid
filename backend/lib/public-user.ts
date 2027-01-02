import type { User } from "@schema";

export type PublicUser = Pick<User, "id" | "email" | "firstName" | "lastName">;

/** The fields of a user's row that the browser may see. */
export function toPublicUser(user: User): PublicUser {
  return { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName };
}
