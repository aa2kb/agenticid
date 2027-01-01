type Person = { address: string; name: string };

/** Writes one side of a message: the name with the address behind it, or only the address. */
export function writePerson(person: Person | undefined): string {
  if (!person) return "";
  return person.name === "" ? person.address : `${person.name} <${person.address}>`;
}
