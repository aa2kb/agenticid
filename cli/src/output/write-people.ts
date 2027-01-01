import { writePerson } from "./write-person";

/** Writes the people a message went to, separated by commas. */
export function writePeople(people: Parameters<typeof writePerson>[0][]): string {
  return people.map((person) => writePerson(person)).join(", ");
}
