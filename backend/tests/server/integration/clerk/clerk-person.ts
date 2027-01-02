type ClerkPerson = {
  id: string;
  firstName: string;
  lastName: string;
  banned: boolean;
  locked: boolean;
  updatedAt: number;
  primaryEmailAddress: { emailAddress: string; verification: { status: string } };
};

/** A person as Clerk's API returns them, last changed at `updatedAt`. */
export function clerkPerson(id: string, updatedAt: number): ClerkPerson {
  return {
    id,
    firstName: "Ada",
    lastName: "L",
    banned: false,
    locked: false,
    updatedAt,
    primaryEmailAddress: {
      emailAddress: `${id}@example.test`,
      verification: { status: "verified" },
    },
  };
}
