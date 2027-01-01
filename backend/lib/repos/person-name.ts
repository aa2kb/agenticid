/** How a person is shown: their full name, or their email address when they gave none. */
export const personName = (person: { email: string; first: string; last: string }): string =>
  [person.first, person.last].filter((part) => part !== "").join(" ") || person.email;
