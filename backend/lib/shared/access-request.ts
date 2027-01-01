/** What the request-access form may send. Shared by the form and the API (backend/lib/access-requests.ts). */
import { z } from "zod";

export const ACCESS_LIMITS = { name: 80, company: 80, note: 500, email: 254 } as const;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const accessRequestInput = z.object({
  email: z
    .string({ error: "Enter a valid email address" })
    .trim()
    .toLowerCase()
    .max(ACCESS_LIMITS.email, "Email is too long")
    .regex(EMAIL_PATTERN, "Enter a valid email address"),
  name: z
    .string()
    .trim()
    .max(ACCESS_LIMITS.name, `Name can have at most ${ACCESS_LIMITS.name} characters`)
    .default(""),
  company: z
    .string()
    .trim()
    .max(ACCESS_LIMITS.company, `Company can have at most ${ACCESS_LIMITS.company} characters`)
    .default(""),
  note: z
    .string()
    .trim()
    .max(ACCESS_LIMITS.note, `The note can have at most ${ACCESS_LIMITS.note} characters`)
    .default(""),
});

export type AccessRequestInput = z.infer<typeof accessRequestInput>;
