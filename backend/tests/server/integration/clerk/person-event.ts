type PersonEvent = {
  id: string;
  first_name: string;
  last_name: string;
  banned: boolean;
  locked: boolean;
  updated_at: number;
  primary_email_address_id: string;
  email_addresses: { id: string; email_address: string; verification?: { status: string } }[];
};

/** A person as a Clerk webhook sends them, last changed at `updatedAt`. */
export function personEvent(id: string, updatedAt: number): PersonEvent {
  return {
    id,
    first_name: "Ada",
    last_name: "L",
    banned: false,
    locked: false,
    updated_at: updatedAt,
    primary_email_address_id: "primary",
    email_addresses: [
      { id: "other", email_address: "other@example.test" },
      { id: "primary", email_address: `${id}@example.test`, verification: { status: "verified" } },
    ],
  };
}
