import { invalidField } from "../invalid-field";
import { EMAIL_MAX, GUESTS_MAX } from "./rules";

const EMAIL = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]{2,}$/;

function cleanAddress(raw: string): string {
  const address = raw.trim();
  const email = address.toLowerCase();
  if (!EMAIL.test(email) || email.length > EMAIL_MAX) {
    throw invalidField("guests", `"${address}" is not an email address`);
  }
  return email;
}

/** Guest addresses, trimmed, lower-cased, without repeats. */
export function cleanGuests(raw: string[]): string[] {
  const emails = [...new Set(raw.map((address) => cleanAddress(address)))];
  if (emails.length > GUESTS_MAX) throw invalidField("guests", `At most ${GUESTS_MAX} guests`);
  return emails;
}
